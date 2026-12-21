"use server";

import { signIn } from "@/lib/auth";
import { cookies } from "next/headers";

export type LoginState = {
  error?: string;
  success?: boolean;
};

function safeRedirectTo(value: FormDataEntryValue | null) {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return "/login/continue";
  }

  return value;
}

export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const login = formData.get("login");
  const password = formData.get("password");
  const redirectTo = safeRedirectTo(formData.get("redirectTo"));

  if (
    typeof login !== "string" ||
    typeof password !== "string" ||
    !login.trim() ||
    !password
  ) {
    return {
      error: "Login ID and password are required.",
    };
  }

  const cookieStore = await cookies();

  try {
    cookieStore.set("rfa_browser_session", "active", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });

    await signIn("credentials", {
      login: login.trim(),
      password,
      redirectTo,
    });

    return {
      success: true,
    };
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "digest" in error &&
      typeof error.digest === "string" &&
      error.digest.startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }

    cookieStore.delete("rfa_browser_session");

    console.error("LOGIN ERROR:", error);

    return {
      error: "Invalid login ID or password.",
    };
  }
}