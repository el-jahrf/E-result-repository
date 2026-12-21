"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

async function getManagementUser() {
  const session = await auth();

  if (!session?.user?.id || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  return session.user.id;
}

export async function updateManagementProfile(formData: FormData) {
  const userId = await getManagementUser();

  const usernameInput = String(formData.get("username") || "")
    .trim()
    .toLowerCase();

  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/admin/settings?error=invalid-email");
  }

  if (
    usernameInput &&
    !/^[a-z0-9_.-]{3,30}$/.test(usernameInput)
  ) {
    redirect("/admin/settings?error=invalid-username");
  }

  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        username: usernameInput || null,
        email,
      },
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      redirect("/admin/settings?error=already-exists");
    }

    throw error;
  }

  revalidatePath("/admin");
  revalidatePath("/admin/settings");

  redirect("/admin/settings?success=profile-updated");
}

export async function updateManagementPassword(formData: FormData) {
  const userId = await getManagementUser();

  const currentPassword = String(formData.get("currentPassword") || "");
  const newPassword = String(formData.get("newPassword") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

  if (!currentPassword || !newPassword || !confirmPassword) {
    redirect("/admin/settings?error=missing-password");
  }

  if (newPassword.length < 8) {
    redirect("/admin/settings?error=short-password");
  }

  if (newPassword !== confirmPassword) {
    redirect("/admin/settings?error=password-mismatch");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });

  if (!user) {
    redirect("/login");
  }

  const passwordValid = await bcrypt.compare(
    currentPassword,
    user.passwordHash
  );

  if (!passwordValid) {
    redirect("/admin/settings?error=wrong-current-password");
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });

  revalidatePath("/admin/settings");

  redirect("/admin/settings?success=password-updated");
}