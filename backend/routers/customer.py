from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from typing import Optional
from services.customer_search_service import search_nearby_customer_products

router = APIRouter(prefix="/api/v1/customer", tags=["Customer Hyperlocal Portal"])

@router.get("/search")
async def customer_text_search(q: Optional[str] = None, category: Optional[str] = None):
    """
    Customer Hyperlocal Text Search Endpoint.
    Searches participating local shops by product name, brand, or category.
    """
    return await search_nearby_customer_products(query_text=q, category=category)

@router.post("/search-image")
async def customer_image_search(
    image: Optional[UploadFile] = File(None),
    query_text: Optional[str] = Form(None)
):
    """
    Customer Hyperlocal Image Search Endpoint (Snap & Find).
    Accepts product photo snap, identifies item via Gemini Vision, and returns nearby shop availability.
    """
    img_bytes = None
    if image:
        img_bytes = await image.read()
    return await search_nearby_customer_products(query_text=query_text, image_bytes=img_bytes)
