import asyncio
from services.sms_service import send_bill_sms, send_udhaar_reminder_sms
from services.billing_service import broadcast_weekly_udhaar_reminders

async def test_sms_formatting():
    print("--- Testing Itemized Bill SMS Formatting ---")
    items = [
        {"product_name": "Maggi 70g", "quantity": 2, "unit_price": 20.0, "total_price": 40.0},
        {"product_name": "Amul Milk 1L", "quantity": 1, "unit_price": 60.0, "total_price": 60.0}
    ]
    sms_res = await send_bill_sms(
        to_phone="9876543210",
        customer_name="Ravi Kumar",
        total_amount=100.0,
        udhaar_amount=60.0,
        total_udhaar_balance=250.0,
        items=items,
        paid_amount=40.0
    )
    print("Bill SMS Status:", sms_res.get("status"))

    print("\n--- Testing Weekly Udhaar SMS Broadcast ---")
    broadcast_res = await broadcast_weekly_udhaar_reminders(shop_id="SHOP001")
    print("Broadcast Status:", broadcast_res.get("success"))
    print("Broadcast AI Response:", broadcast_res.get("ai_response"))
    print("Recipients Count:", len(broadcast_res.get("recipients", [])))
    for r in broadcast_res.get("recipients", []):
        print(f" -> {r['customer_name']} ({r['phone']}): Status={r['sms_status']} Bal=Rs.{r['udhaar_balance']}")

if __name__ == "__main__":
    asyncio.run(test_sms_formatting())
