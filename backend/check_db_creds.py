
import os
import sys

from database import get_user, create_user
from auth import verify_password, get_password_hash

def check_creds():
    users = ["admin", "volunteer", "student"]
    passwords = {
        "admin": "admin123",
        "volunteer": "vol123",
        "student": "stud123"
    }
    
    for username in users:
        print(f"Checking {username}...")
        user = get_user(username)
        if not user:
            print(f"  User {username} NOT FOUND in database!")
            continue
        
        print(f"  User {username} found. Role: {user['role']}")
        pwd = passwords[username]
        match = verify_password(pwd, user["password_hash"])
        if match:
            print(f"  Password MATCHES for {username}")
        else:
            print(f"  Password MISMATCH for {username}!")
            print(f"  Stored hash: {user['password_hash']}")

if __name__ == "__main__":
    check_creds()
