import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import TeacherSettingsForm from "./TeacherSettingsForm";

export const dynamic = "force-dynamic";

export default async function TeacherSettingsPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  if (session.user.role !== "TEACHER" || !session.user.teacherId) {
    redirect("/");
  }

  const teacher = await prisma.teacher.findUnique({
    where: {
      id: session.user.teacherId,
    },
    include: {
      user: {
        select: {
          email: true,
          signatureData: true,
        },
      },
    },
  });

  if (!teacher) {
    redirect("/login");
  }

  const signature =
    teacher.signatureData ||
    teacher.signatureUrl ||
    teacher.user.signatureData ||
    null;

  return (
    <main className="min-h-screen bg-[#F7F1E7] px-4 py-8 text-[#2B211C] sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/teacher"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#7A5038] transition hover:text-[#4A2C20]"
        >
          ← Back to Teacher Dashboard
        </Link>

        <div className="mb-8">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#A17B57]">
            Rising Foundation Academy
          </p>

          <h1 className="mt-2 text-3xl font-bold text-[#4A2C20]">
            Teacher Settings
          </h1>

          <p className="mt-2 text-sm text-[#806B5D]">
            Manage your account, signature and password.
          </p>
        </div>

        <div className="mb-6 rounded-2xl border border-[#C8A878] bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-[#4A2C20]">
            Account Information
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#9A806C]">
                Teacher Name
              </p>
              <p className="mt-1 font-semibold">
                {teacher.firstName} {teacher.lastName}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#9A806C]">
                Staff Number
              </p>
              <p className="mt-1 font-semibold">{teacher.staffNo}</p>
            </div>

            <div className="sm:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#9A806C]">
                Email Address
              </p>
              <p className="mt-1 font-semibold">{teacher.user.email}</p>
            </div>
          </div>
        </div>

        <TeacherSettingsForm initialSignature={signature} />
      </div>
    </main>
  );
}