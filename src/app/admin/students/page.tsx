import Link from "next/link";
import { prisma } from "@/lib/prisma";
import StudentsDirectory from "./StudentsDirectory";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function StudentsPage() {
  const [classes, totalStudents, activeStudents, inactiveStudents] =
    await Promise.all([
      prisma.class.findMany({
        orderBy: {
          name: "asc",
        },
      }),

      prisma.student.count(),

      prisma.student.count({
        where: {
          isActive: true,
        },
      }),

      prisma.student.count({
        where: {
          isActive: false,
        },
      }),
    ]);

  const safeClasses = JSON.parse(JSON.stringify(classes));

  return (
    <main className="min-h-screen bg-school text-school">
      <section className="min-w-0 flex-1">
        <header className="border-b border-school bg-surface">
          <div className="flex min-h-[76px] items-center justify-between px-6 py-4 lg:px-8">
            <div>
              <p className="mb-1 text-xs font-medium text-muted">
                Administration
              </p>

              <h1 className="text-2xl font-bold tracking-tight text-primary">
                Students
              </h1>
            </div>

            <Link
              href="/admin/students/new"
              className="school-button rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm"
            >
              + Add Student
            </Link>
          </div>
        </header>

        <StudentsDirectory
          classes={safeClasses}
          stats={{
            total: totalStudents,
            active: activeStudents,
            inactive: inactiveStudents,
          }}
        />
      </section>
    </main>
  );
}