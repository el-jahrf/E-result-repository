import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import {
  updateManagementProfile,
  updateManagementPassword,
} from "./actions";

type SettingsPageProps = {
  searchParams: Promise<{
    success?: string;
    error?: string;
  }>;
};

export default async function ManagementSettingsPage({
  searchParams,
}: SettingsPageProps) {
  const session = await auth();

  if (!session?.user?.id || session.user.role !== "ADMIN") {
    redirect("/login");
  }

  const [user, params] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        username: true,
        email: true,
      },
    }),
    searchParams,
  ]);

  if (!user) {
    redirect("/login");
  }

  const successMessages: Record<string, string> = {
    "profile-updated": "Your account details have been updated successfully.",
    "password-updated": "Your password has been changed successfully.",
  };

  const errorMessages: Record<string, string> = {
    "invalid-email": "Please enter a valid email address.",
    "invalid-username":
      "Username must be 3–30 characters and contain only letters, numbers, dots, underscores or hyphens.",
    "already-exists":
      "That username or email is already being used by another account.",
    "missing-password": "Please complete all password fields.",
    "short-password": "Your new password must contain at least 8 characters.",
    "password-mismatch": "The new passwords do not match.",
    "wrong-current-password": "Your current password is incorrect.",
  };

  const successMessage = params.success
    ? successMessages[params.success]
    : null;

  const errorMessage = params.error
    ? errorMessages[params.error]
    : null;

  return (
    <div className="min-h-screen bg-[#F7F1E7] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">

        {/* Header */}
        <div className="mb-8">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-[#7A5038]">
            Account Management
          </p>

          <h1 className="text-3xl font-bold text-[#4A2C20]">
            Settings
          </h1>

          <p className="mt-2 text-sm text-[#7A5038]">
            Manage your management account details and security.
          </p>
        </div>

        {/* Notifications */}
        {successMessage && (
          <div className="mb-6 rounded-xl border border-green-300 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
            {successMessage}
          </div>
        )}

        {errorMessage && (
          <div className="mb-6 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {errorMessage}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">

          {/* Account Details */}
          <section className="rounded-2xl border border-[#C8A878] bg-white p-5 shadow-sm sm:p-7">
            <div className="mb-6">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#F7F1E7] text-xl">
                👤
              </div>

              <h2 className="text-xl font-bold text-[#4A2C20]">
                Account Details
              </h2>

              <p className="mt-1 text-sm text-[#7A5038]">
                Update your management username and contact email.
              </p>
            </div>

            <form action={updateManagementProfile} className="space-y-5">

              <div>
                <label
                  htmlFor="username"
                  className="mb-2 block text-sm font-semibold text-[#4A2C20]"
                >
                  Username
                </label>

                <input
                  id="username"
                  name="username"
                  type="text"
                  defaultValue={user.username ?? ""}
                  placeholder="Choose your username"
                  minLength={3}
                  maxLength={30}
                  autoComplete="username"
                  className="w-full rounded-xl border border-[#C8A878] bg-[#FDFBF8] px-4 py-3 text-sm text-[#2B211C] outline-none transition focus:border-[#4A2C20] focus:ring-2 focus:ring-[#C8A878]/40"
                />

                <p className="mt-2 text-xs text-[#7A5038]">
                  This will be your management login username. You can set it
                  or change it here.
                </p>
              </div>

              <div>
                <label
                  htmlFor="email"
                  className="mb-2 block text-sm font-semibold text-[#4A2C20]"
                >
                  Email Address
                </label>

                <input
                  id="email"
                  name="email"
                  type="email"
                  defaultValue={user.email}
                  placeholder="Enter your email address"
                  required
                  autoComplete="email"
                  className="w-full rounded-xl border border-[#C8A878] bg-[#FDFBF8] px-4 py-3 text-sm text-[#2B211C] outline-none transition focus:border-[#4A2C20] focus:ring-2 focus:ring-[#C8A878]/40"
                />

                <p className="mt-2 text-xs text-[#7A5038]">
                  Your email remains your contact and recovery address.
                </p>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-[#4A2C20] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#65402F] active:scale-[0.99]"
              >
                Save Account Details
              </button>
            </form>
          </section>

          {/* Password */}
          <section className="rounded-2xl border border-[#C8A878] bg-white p-5 shadow-sm sm:p-7">
            <div className="mb-6">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#F7F1E7] text-xl">
                🔒
              </div>

              <h2 className="text-xl font-bold text-[#4A2C20]">
                Change Password
              </h2>

              <p className="mt-1 text-sm text-[#7A5038]">
                Keep your management account secure.
              </p>
            </div>

            <form action={updateManagementPassword} className="space-y-5">

              <div>
                <label
                  htmlFor="currentPassword"
                  className="mb-2 block text-sm font-semibold text-[#4A2C20]"
                >
                  Current Password
                </label>

                <input
                  id="currentPassword"
                  name="currentPassword"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter current password"
                  className="w-full rounded-xl border border-[#C8A878] bg-[#FDFBF8] px-4 py-3 text-sm text-[#2B211C] outline-none transition focus:border-[#4A2C20] focus:ring-2 focus:ring-[#C8A878]/40"
                />
              </div>

              <div>
                <label
                  htmlFor="newPassword"
                  className="mb-2 block text-sm font-semibold text-[#4A2C20]"
                >
                  New Password
                </label>

                <input
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Enter new password"
                  className="w-full rounded-xl border border-[#C8A878] bg-[#FDFBF8] px-4 py-3 text-sm text-[#2B211C] outline-none transition focus:border-[#4A2C20] focus:ring-2 focus:ring-[#C8A878]/40"
                />

                <p className="mt-2 text-xs text-[#7A5038]">
                  Use at least 8 characters.
                </p>
              </div>

              <div>
                <label
                  htmlFor="confirmPassword"
                  className="mb-2 block text-sm font-semibold text-[#4A2C20]"
                >
                  Confirm New Password
                </label>

                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Confirm new password"
                  className="w-full rounded-xl border border-[#C8A878] bg-[#FDFBF8] px-4 py-3 text-sm text-[#2B211C] outline-none transition focus:border-[#4A2C20] focus:ring-2 focus:ring-[#C8A878]/40"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl border border-[#4A2C20] bg-white px-5 py-3 text-sm font-semibold text-[#4A2C20] transition hover:bg-[#F7F1E7] active:scale-[0.99]"
              >
                Update Password
              </button>
            </form>
          </section>

        </div>

        {/* Login Information */}
        <div className="mt-6 rounded-2xl border border-[#C8A878] bg-[#FDFBF8] p-5">
          <h3 className="font-bold text-[#4A2C20]">
            Management Login Information
          </h3>

          <p className="mt-2 text-sm leading-6 text-[#7A5038]">
            Your management account uses your username to log in once you have
            set one. Your email address remains available as contact
            information. Teachers will continue using their email addresses,
            while students will continue using their admission numbers.
          </p>
        </div>

      </div>
    </div>
  );
}