import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await auth();

    if (
      !session?.user ||
      session.user.role !== "TEACHER" ||
      !session.user.teacherId
    ) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in as a teacher." },
        { status: 401 },
      );
    }

    const body = await request.json();

    const signatureData = body.signatureData;

    if (
      signatureData !== null &&
      typeof signatureData !== "string"
    ) {
      return NextResponse.json(
        { error: "Invalid signature information." },
        { status: 400 },
      );
    }

    const newSignature =
      typeof signatureData === "string" && signatureData.trim()
        ? signatureData.trim()
        : null;

    if (newSignature) {
      const validImage =
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(
          newSignature,
        );

      if (!validImage) {
        return NextResponse.json(
          { error: "Invalid signature image format." },
          { status: 400 },
        );
      }

      if (newSignature.length > 2_500_000) {
        return NextResponse.json(
          { error: "Signature image is too large. Please draw a smaller signature." },
          { status: 400 },
        );
      }
    }

    const teacher = await prisma.teacher.findFirst({
      where: {
        id: session.user.teacherId,
        userId: session.user.id,
      },
      select: {
        id: true,
      },
    });

    if (!teacher) {
      return NextResponse.json(
        { error: "Teacher account could not be found." },
        { status: 404 },
      );
    }

    const classMasterAssignments =
      await prisma.classMasterAssignment.findMany({
        where: {
          teacherId: teacher.id,
        },
        select: {
          classId: true,
          sessionId: true,
        },
      });

    const enrollmentConditions = classMasterAssignments.map(
      (assignment) => ({
        classId: assignment.classId,
        sessionId: assignment.sessionId,
      }),
    );

    let enrollmentIds: string[] = [];

    if (enrollmentConditions.length > 0) {
      const enrollments = await prisma.enrollment.findMany({
        where: {
          OR: enrollmentConditions,
        },
        select: {
          id: true,
        },
      });

      enrollmentIds = enrollments.map((enrollment) => enrollment.id);
    }

    await prisma.$transaction(async (tx) => {
      await tx.teacher.update({
        where: {
          id: teacher.id,
        },
        data: {
          signatureData: newSignature,
          signatureUrl: newSignature,
        },
      });

      await tx.user.update({
        where: {
          id: session.user.id,
        },
        data: {
          signatureData: newSignature,
        },
      });

      // Update existing subject-teacher signatures,
      // including results that have already been published.
      await tx.result.updateMany({
        where: {
          enteredById: teacher.id,
        },
        data: {
          teacherSignatureSnapshotUrl: newSignature,
        },
      });

      // Update class-teacher signatures on existing term summaries.
      if (enrollmentIds.length > 0) {
        await tx.termSummary.updateMany({
          where: {
            enrollmentId: {
              in: enrollmentIds,
            },
          },
          data: {
            classTeacherSignatureData: newSignature,
            classTeacherSignedAt: newSignature ? new Date() : null,
          },
        });
      }
    });

    return NextResponse.json({
      success: true,
      message: newSignature
        ? "Signature saved successfully."
        : "Signature removed successfully.",
    });
  } catch (error) {
    console.error("Teacher signature update error:", error);

    return NextResponse.json(
      { error: "Unable to update your signature. Please try again." },
      { status: 500 },
    );
  }
}