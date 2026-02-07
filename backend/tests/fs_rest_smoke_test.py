#!/usr/bin/env python3
"""
Smoke test for EC2:

1) Build an explicit REST transport and make a tiny read.
2) Build the high-level client (env-driven) and verify it honors
   GOOGLE_API_USE_GRPC_FOR_FIRESTORE when that env var is explicitly set.
"""

import os, sys, json

SCOPE = ["https://www.googleapis.com/auth/datastore"]

def _creds_and_project():
    from google.oauth2 import service_account
    import google.auth

    project_id = (
        os.getenv("FIREBASE_PROJECT_ID")
        or os.getenv("GOOGLE_CLOUD_PROJECT")
        or os.getenv("GCLOUD_PROJECT")
    )

    creds = None
    saj = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
    if saj:
        info = json.loads(saj)
        creds = service_account.Credentials.from_service_account_info(info, scopes=SCOPE)
        project_id = project_id or info.get("project_id")
    elif os.path.exists("service-account.json"):
        creds = service_account.Credentials.from_service_account_file(
            "service-account.json", scopes=SCOPE
        )
        if not project_id:
            with open("service-account.json", "r", encoding="utf-8") as f:
                project_id = json.load(f).get("project_id", project_id)

    if creds is None:
        creds, adc_project = google.auth.default(scopes=SCOPE)
        project_id = project_id or adc_project

    if not project_id:
        print("[FAIL] No project_id. Set FIREBASE_PROJECT_ID or provide credentials.", file=sys.stderr)
        sys.exit(2)

    return creds, project_id


def step_1_explicit_rest(creds, project_id) -> bool:
    """Force REST transport and perform a minimal call."""
    from google.cloud.firestore_v1.services.firestore import FirestoreClient
    from google.cloud.firestore_v1.services.firestore.transports.rest import FirestoreRestTransport

    transport = FirestoreRestTransport(credentials=creds, host="firestore.googleapis.com")
    client = FirestoreClient(transport=transport)

    parent = f"projects/{project_id}/databases/(default)/documents"
    collection_id = "healthcheck"  # safe, non-reserved name

    # Perform a tiny list with page_size=1; OK if empty
    pager = client.list_documents(
        request={"parent": parent, "collection_id": collection_id, "page_size": 1}
    )
    _ = next(iter(pager), None)

    tname = type(client.transport).__name__
    host = getattr(client.transport, "_host", getattr(client.transport, "host", None))
    print(f"[STEP 1] Explicit client transport: {tname} (host={host})")

    if "RestTransport" in tname:
        print("[STEP 1] ✅ Explicit REST transport verified.")
        return True

    print("[STEP 1] ❌ Expected REST transport, found something else.", file=sys.stderr)
    return False


def step_2_env_honored(creds, project_id) -> tuple[bool, str]:
    """Create high-level client and verify transport against env expectation, if any."""
    from google.cloud.firestore_v1 import Client as HighLevelClient

    # What do we expect?
    env_val = os.getenv("GOOGLE_API_USE_GRPC_FOR_FIRESTORE")
    expectation = None
    if env_val is not None:
        val = env_val.strip().lower()
        if val in ("false", "0", "no", "off"):
            expectation = "REST"
        elif val in ("true", "1", "yes", "on"):
            expectation = "GRPC"

    hl = HighLevelClient(project=project_id, credentials=creds)
    gapic = getattr(hl, "_firestore_api", None) or getattr(hl, "_client", None)
    transport = getattr(gapic, "transport", getattr(gapic, "_transport", None))
    tname = type(transport).__name__
    host = getattr(transport, "_host", getattr(transport, "host", None))

    print(f"[STEP 2] High-level client underlying transport: {tname} (host={host})")
    if expectation is None:
        print("[STEP 2] (No explicit env expectation set; reporting only.)")
        return True, tname

    # Check expectation
    if expectation == "REST" and "RestTransport" in tname:
        print("[STEP 2] ✅ Env requested REST and REST is active.")
        return True, tname
    if expectation == "GRPC" and "GrpcTransport" in tname:
        print("[STEP 2] ✅ Env requested gRPC and gRPC is active.")
        return True, tname

    print(f"[STEP 2] ❌ Env expected {expectation} but transport is {tname}.", file=sys.stderr)
    return False, tname

def step_3_admin_client(creds, project_id):
    import firebase_admin
    from firebase_admin import credentials as admin_creds, firestore as admin_fs

    try:
        # build Admin app from the same creds
        if not firebase_admin._apps:
            if hasattr(creds, "service_account_email"):
                cred = admin_creds.Certificate("service-account.json")
            else:
                cred = admin_creds.ApplicationDefault()
            firebase_admin.initialize_app(cred, {"projectId": project_id})

        db = admin_fs.client()
        gapic = getattr(db, "_firestore_api", None) or getattr(db, "_client", None)
        transport = getattr(gapic, "transport", getattr(gapic, "_transport", None))
        print(f"[STEP 2b] firebase_admin client transport: {type(transport).__name__}")
        return True
    except Exception as e:
        print(f"[STEP 2b] firebase_admin check failed: {e!r}")
        return False



def main():
    creds, project_id = _creds_and_project()
    print(f"[INFO] Project: {project_id}")
    print(f"[INFO] GOOGLE_API_USE_GRPC_FOR_FIRESTORE={os.getenv('GOOGLE_API_USE_GRPC_FOR_FIRESTORE')!r}")

    ok1 = step_1_explicit_rest(creds, project_id)
    if not ok1:
        sys.exit(1)
    
    
    ok3 = step_3_admin_client(creds, project_id)
    # Only fail step 2b if an explicit env expectation was set and violated
    if not ok3 and os.getenv("GOOGLE_API_USE_GRPC_FOR_FIRESTORE") is not None:
        sys.exit(3)


    ok2, _ = step_2_env_honored(creds, project_id)
    # Only fail step 2 if an explicit env expectation was set and violated
    if not ok2 and os.getenv("GOOGLE_API_USE_GRPC_FOR_FIRESTORE") is not None:
        sys.exit(2)

    print("[ALL GOOD] REST works explicitly; env-driven client is acceptable.")
    sys.exit(0)


if __name__ == "__main__":
    main()