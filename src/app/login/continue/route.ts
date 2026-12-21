import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.redirect(
      new URL("/login", request.url),
    );
  }

  let destination = "/";

  switch (session.user.role) {
    case "ADMIN":
      destination = "/admin";
      break;

    case "PRINCIPAL":
      destination = "/principal";
      break;

    case "TEACHER":
      destination = "/teacher";
      break;

    case "STUDENT":
      destination = "/student";
      break;
  }

  return NextResponse.redirect(
    new URL(destination, request.url),
  );
}