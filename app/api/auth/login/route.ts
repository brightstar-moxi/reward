
import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";
import { headers } from "next/headers";

import { api } from "@/convex/_generated/api";

const convex = new ConvexHttpClient(
  process.env.NEXT_PUBLIC_CONVEX_URL!
);

async function verifyPassword(
  password: string,
  storedHash: string
) {
  const parts = storedHash.split(":");

  if (parts.length !== 2) return false;

  const [saltHex, hashHex] = parts;

  if (
    !/^[a-f0-9]{32}$/i.test(saltHex) ||
    !/^[a-f0-9]{64}$/i.test(hashHex)
  ) {
    return false;
  }

  const encoder = new TextEncoder();

  const salt = new Uint8Array(
    saltHex.match(/.{2}/g)!.map((byte) =>
      parseInt(byte, 16)
    )
  );

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: 310000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );

  const derivedHash = Array.from(
    new Uint8Array(derivedBits)
  )
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  return derivedHash === hashHex.toLowerCase();
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();

    const password = String(body.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    // Identify the request IP.
    const requestHeaders = await headers();
    const forwardedFor = requestHeaders.get("x-forwarded-for");

    const ip =
      forwardedFor?.split(",")[0]?.trim() ||
      requestHeaders.get("x-real-ip") ||
      "unknown";

    // Enforce login rate limits.
    const limit = await convex.mutation(
      api.authRateLimit.checkLoginLimit,
      { ip, email }
    );

    if (!limit.allowed) {
      const retryAfter = Math.max(
        1,
        Math.ceil(limit.retryAfter / 1000)
      );

      return NextResponse.json(
        {
          error: "Too many login attempts. Please try again later.",
          retryAfter,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfter),
          },
        }
      );
    }

    // Find account.
    const user = await convex.query(
      api.users.getByEmail,
      { email }
    );

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (user.status !== "active") {
      return NextResponse.json(
        { error: "Your account is currently suspended." },
        { status: 403 }
      );
    }

    // Verify password.
    const validPassword = await verifyPassword(
      password,
      user.passwordHash
    );

    if (!validPassword) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    // Create session.
    const session = await convex.mutation(
      api.sessions.create,
      { userId: user._id }
    );

    const response = NextResponse.json({
      success: true,
    });

    response.cookies.set("session_token", session.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      //maxAge: 60 * 60 * 24 * 30,


      maxAge: 6 * 60 * 60,
      // maxAge: 60,
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);

    return NextResponse.json(
      {
        error: "Unable to sign in. Please try again.",
      },
      { status: 500 }
    );
  }
}
