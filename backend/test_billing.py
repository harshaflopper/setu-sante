import requests
import json

BASE_URL = "http://localhost:8000/api/v1"

def test_billing_flow():
    print("--- 1. Testing GET /customers ---")
    res = requests.get(f"{BASE_URL}/customers?shop_id=SHOP001")
    print(f"Status: {res.status_code}")
    print(f"Response: {res.json()}")

    print("\n--- 2. Testing POST /create-bill (Simulated Voice Bill) ---")
    data = {
        "shop_id": "SHOP001",
        "mode": "BILL"
    }
    # Create bill with mock text/audio request
    res = requests.post(f"{BASE_URL}/create-bill", data=data)
    print(f"Status: {res.status_code}")
    print(f"Response: {res.json()}")

    print("\n--- 3. Testing POST /udhaar/payment (Udhaar Payment Settlement) ---")
    payment_payload = {
        "shop_id": "SHOP001",
        "customer_name": "Ravi Kumar",
        "customer_phone": "9876543210",
        "amount": 200.0
    }
    res = requests.post(f"{BASE_URL}/udhaar/payment", json=payment_payload)
    print(f"Status: {res.status_code}")
    print(f"Response: {res.json()}")

    print("\n--- 4. Testing GET /bills ---")
    res = requests.get(f"{BASE_URL}/bills?shop_id=SHOP001")
    print(f"Status: {res.status_code}")
    print(f"Response: {res.json()}")

if __name__ == "__main__":
    test_billing_flow()
