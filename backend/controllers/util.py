from flask import  g

def get_uid() -> str:
    return g.user["uid"]