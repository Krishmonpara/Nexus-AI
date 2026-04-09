from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
)
from app.models.user import User
from app.schemas.auth import LoginRequest, SignupRequest, TokenResponse
from app.schemas.common import err, ok

router = APIRouter()


@router.post("/login")
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == payload.email))
    user = result.scalar_one_or_none()
    if not user or not verify_password(payload.password, user.hashed_password):
        return err("AUTH_INVALID", "Invalid email or password")

    access = create_access_token(user.id, extra={"email": user.email, "role": user.role})
    refresh = create_refresh_token(user.id)

    return ok(
        TokenResponse(
            access_token=access,
            refresh_token=refresh,
            user={
                "id": user.id,
                "email": user.email,
                "full_name": user.full_name,
                "role": user.role,
            },
        ).model_dump()
    )


@router.post("/signup")
async def signup(payload: SignupRequest, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(User).where(User.email == payload.email))
    if existing.scalar_one_or_none():
        return err("AUTH_EXISTS", "Email already registered")

    user = User(
        email=payload.email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name,
        role=payload.role,
    )
    db.add(user)
    await db.flush()

    access = create_access_token(user.id, extra={"email": user.email, "role": user.role})
    refresh = create_refresh_token(user.id)

    return ok(
        TokenResponse(
            access_token=access,
            refresh_token=refresh,
            user={
                "id": user.id,
                "email": user.email,
                "full_name": user.full_name,
                "role": user.role,
            },
        ).model_dump()
    )
