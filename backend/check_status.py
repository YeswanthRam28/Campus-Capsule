import asyncio
import json
from database import get_all_incidents

async def check():
    incidents = await get_all_incidents()
    print(f"TOTAL_INCIDENTS: {len(incidents)}")
    if incidents:
        # Check last 5 incidents
        for i, inc in enumerate(incidents[:5]):
            print(f"-- INCIDENT {i} --")
            print(f"ID: {inc.get('id')}")
            print(f"STATUS: {inc.get('status')}")
            fusion = inc.get('fusion_analysis')
            print(f"FUSION_DATA_PRESENT: {fusion is not None}")
            if fusion:
                print(f"FUSION_KEYS: {list(fusion.keys())}")
            print(f"TYPE: {inc.get('classification', {}).get('incident_type', 'N/A')}")

if __name__ == "__main__":
    asyncio.run(check())
