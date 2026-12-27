"""Secure CLI tool to create or promote an admin account (never exposed over HTTP).

Usage (interactive — password hidden):
  .\\venv\\Scripts\\python.exe create_admin.py

Usage (non-interactive using an environment variable for the password):
  $env:NEW_ADMIN_PASSWORD="StrongPassword123!"
  .\\venv\\Scripts\\python.exe create_admin.py --name "Site Admin" --email "you@example.com" --password-env NEW_ADMIN_PASSWORD
"""

import argparse
import getpass
import os
import sys

from config import Config
from database import create_tables, init_engine
from seed import create_or_update_admin


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Securely create or update a Krikbuzz Live admin account."
    )
    parser.add_argument("--name", help="Full name of the admin user")
    parser.add_argument("--email", help="Email address of the admin user")
    parser.add_argument(
        "--password-env",
        help="Name of an environment variable holding the admin password (avoids shell history).",
    )
    args = parser.parse_args()

    name = (args.name or input("Admin full name: ")).strip()
    email = (args.email or input("Admin email: ")).strip().lower()

    if args.password_env:
        password = os.getenv(args.password_env, "")
        if not password:
            print(f"ERROR: Environment variable '{args.password_env}' is empty or not set.", file=sys.stderr)
            return 1
    else:
        password = getpass.getpass("Admin password (min 8 chars, hidden): ")
        confirm = getpass.getpass("Confirm admin password: ")
        if password != confirm:
            print("ERROR: Passwords do not match.", file=sys.stderr)
            return 1

    init_engine(Config.DATABASE_URL)
    create_tables()

    try:
        user, created = create_or_update_admin(
            name=name,
            email=email,
            password=password,
            update_existing=True,
        )
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    action = "Created" if created else "Updated/promoted"
    print(f"{action} admin account successfully in {Config.DATABASE_URL.split('://')[0]}:")
    print(f"  ID    : {user['id']}")
    print(f"  Name  : {user['name']}")
    print(f"  Email : {user['email']}")
    print(f"  Role  : {user['role']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
