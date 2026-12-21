import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const DEFAULT_LIMIT = 10;
const LOAD_MORE_LIMIT = 5;
const MAX_LIMIT = 50;

export async function GET(request: NextRequest) {
  try {
    const session = await auth();

    if (!session?.user?.id || session.user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 },
      );
    }

    const params = request.nextUrl.searchParams;

    const search = (params.get("search") || "").trim();
    const classId = params.get("classId") || "ALL";
    const status = params.get("status") || "ALL";

    const requestedLimit = params.has("limit")
      ? Number(params.get("limit"))
      : DEFAULT_LIMIT;

    const requestedOffset = params.has("offset")
      ? Number(params.get("offset"))
      : 0;

    const limit = Math.min(
      MAX_LIMIT,
      Math.max(
        1,
        Number.isFinite(requestedLimit)
          ? Math.floor(requestedLimit)
          : DEFAULT_LIMIT,
      ),
    );

    const offset = Math.max(
      0,
      Number.isFinite(requestedOffset)
        ? Math.floor(requestedOffset)
        : 0,
    );

    if (!["ALL", "ACTIVE", "INACTIVE"].includes(status)) {
      return NextResponse.json(
        { success: false, error: "Invalid student status filter." },
        { status: 400 },
      );
    }

    const conditions: Prisma.Sql[] = [];

    if (status === "ACTIVE") {
      conditions.push(Prisma.sql`s."isActive" = true`);
    } else if (status === "INACTIVE") {
      conditions.push(Prisma.sql`s."isActive" = false`);
    }

    if (classId === "NOT_ENROLLED") {
      conditions.push(Prisma.sql`le."studentId" IS NULL`);
    } else if (classId !== "ALL") {
      conditions.push(Prisma.sql`le."classId" = ${classId}`);
    }

    if (search) {
      const searchTerm = `%${search}%`;

      conditions.push(
        Prisma.sql`(
          s."firstName" ILIKE ${searchTerm}
          OR s."middleName" ILIKE ${searchTerm}
          OR s."lastName" ILIKE ${searchTerm}
          OR s."admissionNo" ILIKE ${searchTerm}
          OR concat_ws(
            ' ',
            c."name",
            c."arm",
            c."stream"
          ) ILIKE ${searchTerm}
          OR concat_ws(
            ' ',
            s."firstName",
            s."middleName",
            s."lastName"
          ) ILIKE ${searchTerm}
        )`,
      );
    }

    const whereSql =
      conditions.length > 0
        ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`
        : Prisma.empty;

    const latestEnrollmentSql = Prisma.sql`
      WITH latest_enrollment AS (
        SELECT DISTINCT ON (e."studentId")
          e."studentId",
          e."classId"
        FROM "Enrollment" e
        ORDER BY
          e."studentId",
          e."createdAt" DESC,
          e."id" DESC
      )
    `;

    const [matchingRows, totalRows] = await Promise.all([
      prisma.$queryRaw<Array<{ id: string }>>`
        ${latestEnrollmentSql}
        SELECT s."id"
        FROM "Student" s
        LEFT JOIN latest_enrollment le
          ON le."studentId" = s."id"
        LEFT JOIN "Class" c
          ON c."id" = le."classId"
        ${whereSql}
        ORDER BY s."admissionNo" ASC
        LIMIT ${limit}
        OFFSET ${offset}
      `,

      prisma.$queryRaw<Array<{ count: bigint }>>`
        ${latestEnrollmentSql}
        SELECT COUNT(*) AS count
        FROM "Student" s
        LEFT JOIN latest_enrollment le
          ON le."studentId" = s."id"
        LEFT JOIN "Class" c
          ON c."id" = le."classId"
        ${whereSql}
      `,
    ]);

    const total = Number(totalRows[0]?.count ?? 0);
    const studentIds = matchingRows.map((row) => row.id);

    const students = studentIds.length
      ? await prisma.student.findMany({
          where: {
            id: {
              in: studentIds,
            },
          },
          select: {
            id: true,
            admissionNo: true,
            firstName: true,
            middleName: true,
            lastName: true,
            gender: true,
            isActive: true,
            photoData: true,
            enrollments: {
              orderBy: [
                { createdAt: "desc" },
                { id: "desc" },
              ],
              take: 1,
              include: {
                class: true,
                session: true,
              },
            },
          },
        })
      : [];

    const studentsById = new Map(
      students.map((student) => [student.id, student]),
    );

    const orderedStudents = studentIds
      .map((id) => studentsById.get(id))
      .filter((student) => student !== undefined);

    return NextResponse.json({
      success: true,
      students: orderedStudents,
      total,
      offset,
      limit,
      hasMore: offset + orderedStudents.length < total,
      nextOffset: offset + orderedStudents.length,
      loadMoreLimit: LOAD_MORE_LIMIT,
    });
  } catch (error) {
    console.error("Student directory error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Failed to load student directory.",
      },
      { status: 500 },
    );
  }
}