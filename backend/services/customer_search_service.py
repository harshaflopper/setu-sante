import re
import json
import httpx
import base64
from typing import List, Dict, Any, Optional
from config import settings
from db import get_supabase, LOCAL_MEMORY_STORE

# Participating local shops with proper categories and realistic GPS location coordinates
DEFAULT_PARTICIPATING_SHOPS = [
    {
        "shop_id": "SHOP001",
        "shop_name": "Sri Lakshmi Kirana & General Store",
        "owner_name": "Ramji Sharma",
        "category": "Kirana & General",
        "address": "Main Road, Ward 4, Bhopalgarh Village",
        "phone": "+91 9876543210",
        "distance_km": 0.3,
        "lat": 26.6382,
        "lng": 73.4912,
        "is_primary": True
    },
    {
        "shop_id": "SHOP002",
        "shop_name": "Gupta Kirana & Provisions",
        "owner_name": "Suresh Gupta",
        "category": "Kirana & Provisions",
        "address": "Bus Stand Circle, Near Panchayat Office",
        "phone": "+91 9812345678",
        "distance_km": 0.8,
        "lat": 26.6430,
        "lng": 73.4950,
        "is_primary": False
    },
    {
        "shop_id": "SHOP003",
        "shop_name": "Sharma Electricals & Hardware",
        "owner_name": "Sharma Ji",
        "category": "Hardware & Electricals",
        "address": "Station Road, Opposite Govt School",
        "phone": "+91 9765432109",
        "distance_km": 1.2,
        "lat": 26.6320,
        "lng": 73.4850,
        "is_primary": False
    },
    {
        "shop_id": "SHOP004",
        "shop_name": "Verma Medical & Pharmacy",
        "owner_name": "Dr. Verma",
        "category": "Pharmacy & Personal Care",
        "address": "Hospital Road, Sector 4",
        "phone": "+91 9988776655",
        "distance_km": 1.7,
        "lat": 26.6390,
        "lng": 73.4810,
        "is_primary": False
    }
]

# Baseline stock for neighboring shops by domain category
SHOP_CATALOGS = {
    "SHOP001": [
        {"id": "p1-1", "name": "Maggi Masala Noodles 70g", "brand": "Nestle", "category": "Kirana & Grocery", "selling_price": 14.0, "quantity": 12, "unit": "packet"},
        {"id": "p1-2", "name": "Tic Tac Mint Mouth Freshener 14.5g", "brand": "Ferrero", "category": "Snacks & Confectionery", "selling_price": 10.0, "quantity": 25, "unit": "piece"},
        {"id": "p1-3", "name": "Parle-G Gold Biscuit 100g", "brand": "Parle", "category": "Snacks & Bakery", "selling_price": 10.0, "quantity": 30, "unit": "packet"},
        {"id": "p1-4", "name": "Tata Salt Iodized 1kg", "brand": "Tata", "category": "Kirana & Grocery", "selling_price": 28.0, "quantity": 15, "unit": "packet"},
    ],
    "SHOP002": [
        {"id": "p2-1", "name": "Maggi Masala Noodles 70g", "brand": "Nestle", "category": "Kirana & Grocery", "selling_price": 14.0, "quantity": 7, "unit": "packet"},
        {"id": "p2-2", "name": "Tic Tac Spearmint 14.5g", "brand": "Ferrero", "category": "Snacks & Confectionery", "selling_price": 10.0, "quantity": 14, "unit": "piece"},
        {"id": "p2-3", "name": "Aashirvaad Shuddh Chakki Atta 5kg", "brand": "ITC", "category": "Kirana & Grocery", "selling_price": 245.0, "quantity": 8, "unit": "bag"},
    ],
    "SHOP003": [
        {"id": "p3-1", "name": "Anchor 16A Modular Switch", "brand": "Panasonic", "category": "Hardware & Electricals", "selling_price": 45.0, "quantity": 18, "unit": "piece"},
        {"id": "p3-2", "name": "Syska 12W B22 LED Bulb (Cool Day White)", "brand": "Syska", "category": "Hardware & Electricals", "selling_price": 99.0, "quantity": 24, "unit": "piece"},
        {"id": "p3-3", "name": "Anchor 3-Pin Plug 6A Top", "brand": "Panasonic", "category": "Hardware & Electricals", "selling_price": 30.0, "quantity": 15, "unit": "piece"},
        {"id": "p3-4", "name": "Insulation PVC Electrical Tape (Black)", "brand": "Steelgrip", "category": "Hardware & Electricals", "selling_price": 15.0, "quantity": 40, "unit": "roll"},
    ],
    "SHOP004": [
        {"id": "p4-1", "name": "Dettol Antiseptic Liquid 100ml", "brand": "Reckitt", "category": "Personal Care & Health", "selling_price": 38.0, "quantity": 9, "unit": "bottle"},
        {"id": "p4-2", "name": "Dettol Original Bath Soap 75g", "brand": "Reckitt", "category": "Personal Care & Health", "selling_price": 35.0, "quantity": 20, "unit": "piece"},
        {"id": "p4-3", "name": "Crocin 650mg Paracetamol Tablets", "brand": "GSK", "category": "Personal Care & Health", "selling_price": 32.0, "quantity": 50, "unit": "strip"}
    ]
}

async def _analyze_search_intent_with_gemini_llm(user_query: str, all_db_products: List[Dict[str, Any]]) -> List[str]:
    """
    Uses Gemini 2.5 Flash LLM to understand customer intent, typos, colloquialisms,
    and semantically match products in our database.
    """
    if not settings.GEMINI_API_KEY or not user_query:
        return []

    # Format products list for LLM context
    catalog_summary = []
    for p in all_db_products[:30]:
        catalog_summary.append(f"ID: {p.get('id')} | Name: {p.get('name')} | Brand: {p.get('brand')} | Category: {p.get('category')}")

    prompt = f"""
    You are an AI Search Understanding Engine for local Kirana/hardware stores.
    Customer Query: "{user_query}"
    
    Database Catalog Available:
    {json.dumps(catalog_summary, indent=2)}

    Analyze the customer query. Account for typos (e.g. 'tictac' -> 'Tic Tac', 'maggie' -> 'Maggi', 'switch' -> 'Anchor Switch'),
    brand variants, and intent.
    Return a raw JSON list of product IDs from the catalog that semantically match what the customer wants.

    Output ONLY raw valid JSON:
    ["matching_id_1", "matching_id_2"]
    No markdown formatting.
    """
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={settings.GEMINI_API_KEY}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}]
    }

    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            res = await client.post(url, json=payload)
            if res.status_code == 200:
                text = res.json().get("candidates", [])[0].get("content", {}).get("parts", [])[0].get("text", "")
                clean_json = re.sub(r'```json\s*|\s*```', '', text).strip()
                parsed_ids = json.loads(clean_json)
                if isinstance(parsed_ids, list):
                    return [str(i) for i in parsed_ids]
    except Exception as e:
        print(f"Gemini LLM Search Intent Exception: {e}")

    return []

async def search_nearby_customer_products(
    query_text: Optional[str] = None,
    image_bytes: Optional[bytes] = None,
    audio_bytes: Optional[bytes] = None,
    category: Optional[str] = None
) -> Dict[str, Any]:
    """
    Multimodal AI Customer Product Search.
    Queries live products from Supabase DB & local memory store for SHOP001 (actual store),
    and domain-matched baseline catalogs for neighboring shops.
    Prioritizes SHOP001 (Primary DB store) at the top.
    """
    identified_product = query_text or ""
    ai_extracted_details = None

    # Step 1: Process Image Snap if uploaded by customer using Gemini Flash Vision
    if image_bytes and len(image_bytes) > 100 and settings.GEMINI_API_KEY:
        ai_extracted_details = await _identify_product_from_image(image_bytes)
        if ai_extracted_details and ai_extracted_details.get("product_name"):
            identified_product = ai_extracted_details.get("product_name")

    # Step 2: Fetch Products from Supabase DB & Local Memory Store for SHOP001
    supabase = get_supabase()
    db_products_shop001 = []
    
    if supabase:
        try:
            res = supabase.table("products").select("*").eq("shop_id", "SHOP001").execute()
            if res and res.data:
                db_products_shop001.extend(res.data)
        except Exception as e:
            print(f"Error fetching Supabase products for customer search: {e}")

    # Merge in-memory local products for SHOP001
    local_prods = LOCAL_MEMORY_STORE.get("products", [])
    for lp in local_prods:
        if not any(p.get("id") == lp.get("id") for p in db_products_shop001):
            db_products_shop001.append(lp)

    # Gather all available database products across all shops for LLM intent analysis
    all_all_db_products = []
    for sid, cat_list in SHOP_CATALOGS.items():
        if sid == "SHOP001":
            all_all_db_products.extend(db_products_shop001)
            for default_p in cat_list:
                if not any(p.get("name", "").lower() == default_p["name"].lower() for p in all_all_db_products):
                    all_all_db_products.append(default_p)
        else:
            all_all_db_products.extend(cat_list)

    # Step 3: Use Gemini 2.5 Flash LLM to analyze customer search intent against DB
    llm_matched_ids = []
    if identified_product.strip():
        llm_matched_ids = await _analyze_search_intent_with_gemini_llm(identified_product.strip(), all_all_db_products)

    # Clean query tokens for fallback fuzzy search
    query_raw = (identified_product or "").strip().lower()
    query_normalized = query_raw.replace("tiktak", "tic tac").replace("tictac", "tic tac").replace("maggie", "maggi")
    query_tokens = [t for t in re.split(r'\s+', query_normalized) if len(t) > 1]

    matching_results = []

    for shop in DEFAULT_PARTICIPATING_SHOPS:
        sid = shop["shop_id"]
        
        # Build candidate products list for this shop
        shop_candidates = []
        if sid == "SHOP001":
            shop_candidates.extend(db_products_shop001)
            for default_p in SHOP_CATALOGS["SHOP001"]:
                if not any(p.get("name", "").lower() == default_p["name"].lower() for p in shop_candidates):
                    shop_candidates.append(default_p)
        else:
            shop_candidates.extend(SHOP_CATALOGS.get(sid, []))

        # Filter matching items in this shop
        shop_matches = []
        for p in shop_candidates:
            p_id = str(p.get("id"))
            p_name = (p.get("name") or "").lower()
            p_brand = (p.get("brand") or "").lower()
            p_cat = (p.get("category") or "").lower()

            # Match Check 1: LLM Semantic Match Result
            is_match = p_id in llm_matched_ids

            # Match Check 2: Fuzzy & Substring Match
            if not is_match:
                if not query_raw:
                    is_match = True
                elif query_normalized in p_name or query_raw in p_name or p_name in query_normalized:
                    is_match = True
                elif query_tokens and any(token in p_name or token in p_brand for token in query_tokens):
                    is_match = True

            if is_match:
                qty = float(p.get("quantity") or 0)
                shop_matches.append({
                    "product_id": p.get("id"),
                    "product_name": p.get("name"),
                    "brand": p.get("brand", "Local"),
                    "category": p.get("category", "General"),
                    "selling_price": float(p.get("selling_price") or 0),
                    "quantity": qty,
                    "unit": p.get("unit", "units"),
                    "is_in_stock": qty > 0,
                    "stock_badge": f"{int(qty)} in Stock" if qty > 0 else "Out of Stock"
                })

        # ONLY add this shop to search results if it carries matching products!
        if shop_matches:
            matching_results.append({
                "shop": shop,
                "matched_products": shop_matches
            })

    # Prioritize SHOP001 (Our Primary DB Store) at top row #1, then sort by distance
    matching_results.sort(key=lambda x: (0 if x["shop"].get("is_primary") else 1, x["shop"]["distance_km"]))

    return {
        "searched_query": identified_product or "All Local Products",
        "ai_identified_details": ai_extracted_details,
        "total_shops_found": len(matching_results),
        "shop_results": matching_results
    }

async def _identify_product_from_image(image_bytes: bytes) -> Optional[Dict[str, Any]]:
    """Uses Gemini Flash Vision to parse product photo uploaded by customer."""
    b64_img = base64.b64encode(image_bytes).decode("utf-8")
    prompt = """
    Analyze this product photo uploaded by a customer looking to buy it in a local Kirana/hardware shop.
    Identify:
    1. Full Brand and Product Name (e.g. Maggi Masala Noodles 70g, Anchor 16A Switch, Parle-G 100g, Tic Tac Mint, Dettol Soap).
    2. Category (Groceries, Dairy, Electrical, Hardware, Snacks, Personal Care).

    Return ONLY a raw valid JSON object:
    {
      "product_name": "Full Product Name",
      "brand": "Brand Name or Unbranded",
      "category": "Category Name"
    }
    No markdown formatting or extra text.
    """
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={settings.GEMINI_API_KEY}"
    payload = {
        "contents": [{
            "parts": [
                {"text": prompt},
                {"inline_data": {"mime_type": "image/jpeg", "data": b64_img}}
            ]
        }]
    }
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            res = await client.post(url, json=payload)
            if res.status_code == 200:
                text = res.json().get("candidates", [])[0].get("content", {}).get("parts", [])[0].get("text", "")
                clean_json = re.sub(r'```json\s*|\s*```', '', text).strip()
                return json.loads(clean_json)
    except Exception as e:
        print(f"Gemini image identification error: {e}")
    return None
