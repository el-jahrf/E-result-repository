"use client";

import { useEffect, useMemo, useState } from "react";
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import bwipjs from "bwip-js/browser";

type Student = {
  id: string;
  admissionNo: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  isActive: boolean;
};

type AcademicSession = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
};

type SchoolClass = {
  id: string;
  name: string;
  level: string;
  arm: string | null;
  stream: string | null;
  section: string;
};

type ResultPin = {
  id: string;
  pin: string;
  studentId: string;
  sessionId: string;
  term: "FIRST" | "SECOND" | "THIRD";
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  createdAt: string;
  student: {
    id: string;
    admissionNo: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    enrollments: {
      class: SchoolClass;
    }[];
  };
  session: {
    id: string;
    name: string;
  };
};

type GenerationMode = "student" | "class" | "all";

const terms = [
  { value: "FIRST", label: "First Term" },
  { value: "SECOND", label: "Second Term" },
  { value: "THIRD", label: "Third Term" },
];

const C = {
  navy: "#2B211C",
  navyLight: "#4A2C20",
  blue: "#7A5038",
  blueLight: "#F1E7D8",
  cyan: "#C8A878",
  background: "#F7F1E7",
  white: "#FFFCF7",
  text: "#2B211C",
  muted: "#806B5A",
  border: "#DCCBB4",
  green: "#287653",
  greenBg: "#E8F2EA",
  red: "#B94A48",
  redBg: "#F8EAE7",
  orange: "#A87535",
};

const pdfColors = {
  navy: rgb(0.169, 0.129, 0.110),
  navyLight: rgb(0.290, 0.173, 0.125),
  blue: rgb(0.478, 0.314, 0.220),
  cyan: rgb(0.784, 0.659, 0.471),
  white: rgb(1, 0.988, 0.969),
  text: rgb(0.169, 0.129, 0.110),
  muted: rgb(0.502, 0.420, 0.353),
  border: rgb(0.863, 0.796, 0.706),
  light: rgb(0.965, 0.941, 0.902),
};

function studentName(student: {
  firstName: string;
  middleName?: string | null;
  lastName: string;
}) {
  return [student.firstName, student.middleName, student.lastName]
    .filter(Boolean)
    .join(" ");
}

function className(item: SchoolClass) {
  return [item.name, item.arm, item.stream]
    .filter(Boolean)
    .join(" ");
}

function getPinClass(pin: ResultPin) {
  return pin.student.enrollments?.[0]?.class || null;
}

function getClassLabel(pin: ResultPin) {
  const item = getPinClass(pin);
  return item ? className(item) : "Unassigned";
}

function cleanFilename(value: string) {
  return value.replace(/[^a-z0-9-_]/gi, "-");
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function drawPdfText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  size: number,
  font: PDFFont,
  color: ReturnType<typeof rgb>,
  maxWidth?: number
) {
  let output = text || "-";

  if (maxWidth) {
    while (
      output.length > 1 &&
      font.widthOfTextAtSize(output, size) > maxWidth
    ) {
      output = output.slice(0, -2) + "…";
    }
  }

  page.drawText(output, {
    x,
    y,
    size,
    font,
    color,
  });
}

/**
 * Creates a rounded version of the academy logo.
 * This is used only in the PDF scratch-card header.
 */
async function createRoundedLogo(response: Response) {
  const imageBlob = await response.blob();
  const imageBitmap = await createImageBitmap(imageBlob);

  const canvas = document.createElement("canvas");
  const size = 240;

  canvas.width = size;
  canvas.height = size;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Could not prepare the academy logo.");
  }

  const padding = 5;
  const radius = 28;

  context.clearRect(0, 0, size, size);

  context.beginPath();
  context.moveTo(padding + radius, padding);
  context.lineTo(size - padding - radius, padding);
  context.quadraticCurveTo(
    size - padding,
    padding,
    size - padding,
    padding + radius
  );
  context.lineTo(size - padding, size - padding - radius);
  context.quadraticCurveTo(
    size - padding,
    size - padding,
    size - padding - radius,
    size - padding
  );
  context.lineTo(padding + radius, size - padding);
  context.quadraticCurveTo(
    padding,
    size - padding,
    padding,
    size - padding - radius
  );
  context.lineTo(padding, padding + radius);
  context.quadraticCurveTo(
    padding,
    padding,
    padding + radius,
    padding
  );
  context.closePath();
  context.clip();

  context.fillStyle = "#FFFCF7";
  context.fillRect(0, 0, size, size);

  const imageRatio = imageBitmap.width / imageBitmap.height;

  let drawWidth = size - padding * 2;
  let drawHeight = size - padding * 2;

  if (imageRatio > 1) {
    drawHeight = drawWidth / imageRatio;
  } else {
    drawWidth = drawHeight * imageRatio;
  }

  context.drawImage(
    imageBitmap,
    (size - drawWidth) / 2,
    (size - drawHeight) / 2,
    drawWidth,
    drawHeight
  );

  imageBitmap.close();

  return canvas.toDataURL("image/png");
}

/**
 * The QR code opens the student's Verify Result page.
 * Session and term are query parameters.
 * The PIN is in the URL fragment so it is not sent to the server
 * as part of the normal HTTP request.
 */
async function createStudentQrCode(pin: ResultPin) {
  const url = new URL("/student/results", window.location.origin);

  url.searchParams.set("sessionId", pin.sessionId);
  url.searchParams.set("term", pin.term);

  url.hash = `pin=${encodeURIComponent(pin.pin)}`;

  const canvas = document.createElement("canvas");

  bwipjs.toCanvas(canvas, {
    bcid: "qrcode",
    text: url.toString(),
    scale: 6,
    backgroundcolor: "FFFCF7",
    barcolor: "2B211C",
    padding: 3,
  });

  return canvas.toDataURL("image/png");
}

async function generatePinPdf(
  pins: ResultPin[],
  sessionName: string,
  termLabel: string
) {
  if (!pins.length) {
    throw new Error("There are no PINs to export.");
  }

  const pdf = await PDFDocument.create();

  const regularFont = await pdf.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const monoFont = await pdf.embedFont(StandardFonts.CourierBold);

  // Load the academy logo once for the entire PDF.
  let logoImage: Awaited<ReturnType<typeof pdf.embedPng>> | null = null;

  try {
    const logoResponse = await fetch("/school-logo.png");

    if (logoResponse.ok) {
      const roundedLogoData = await createRoundedLogo(logoResponse);
      logoImage = await pdf.embedPng(roundedLogoData);
    }
  } catch (error) {
    console.warn("Could not load school logo for PDF:", error);
  }

  const pageWidth = 595.28;
  const pageHeight = 841.89;

  const margin = 25;
  const gap = 12;
  const columns = 2;
  const rows = 4;

  const cardWidth = (pageWidth - margin * 2 - gap) / columns;
  const cardHeight = (pageHeight - margin * 2 - gap * 3) / rows;

  for (let index = 0; index < pins.length; index++) {
    if (index % 8 === 0) {
      pdf.addPage([pageWidth, pageHeight]);
    }

    const page = pdf.getPages()[pdf.getPageCount() - 1];

    const position = index % 8;
    const column = position % columns;
    const row = Math.floor(position / columns);

    const x = margin + column * (cardWidth + gap);

    const y =
      pageHeight -
      margin -
      (row + 1) * cardHeight -
      row * gap;

    const pin = pins[index];
    const student = pin.student;
    const studentFullName = studentName(student);

    // Card background
    page.drawRectangle({
      x,
      y,
      width: cardWidth,
      height: cardHeight,
      color: pdfColors.white,
      borderColor: pdfColors.border,
      borderWidth: 0.9,
    });

    // Premium dark header
    page.drawRectangle({
      x,
      y: y + cardHeight - 52,
      width: cardWidth,
      height: 52,
      color: pdfColors.navy,
    });

    // Accent strip
    page.drawRectangle({
      x,
      y: y + cardHeight - 55,
      width: cardWidth,
      height: 3,
      color: pdfColors.cyan,
    });

    // School name aligned to the left edge.
    drawPdfText(
      page,
      "RISING FOUNDATION ACADEMY",
      x + 13,
      y + cardHeight - 22,
      8.2,
      boldFont,
      pdfColors.white,
      cardWidth - 85
    );

    drawPdfText(
      page,
      "ACADEMY FOR EXCELLENCE",
      x + 13,
      y + cardHeight - 37,
      5.8,
      regularFont,
      pdfColors.cyan,
      cardWidth - 85
    );

    drawPdfText(
      page,
      "RESULT ACCESS",
      x + 13,
      y + cardHeight - 49,
      5.2,
      boldFont,
      pdfColors.white
    );

    // Academy logo moved to the right side of the header.
    // Its corners are rounded by createRoundedLogo().
    if (logoImage) {
      page.drawImage(logoImage, {
        x: x + cardWidth - 47,
        y: y + cardHeight - 45,
        width: 34,
        height: 34,
      });
    }

    // Student details moved slightly upward to create
    // visible space between CLASS and the session section.
    const detailsY = y + cardHeight - 68;

    drawPdfText(
      page,
      "STUDENT INFORMATION",
      x + 13,
      detailsY,
      6,
      boldFont,
      pdfColors.blue
    );

    const details = [
      ["NAME", studentFullName],
      ["ADMISSION NO.", student.admissionNo],
      ["CLASS", getClassLabel(pin)],
    ];

    let detailY = detailsY - 14;

    for (const [label, value] of details) {
      drawPdfText(
        page,
        label,
        x + 13,
        detailY,
        5.2,
        boldFont,
        pdfColors.muted
      );

      drawPdfText(
        page,
        value,
        x + 78,
        detailY,
        6.4,
        regularFont,
        pdfColors.text,
        103
      );

      detailY -= 14;
    }

    // QR code positioned fully below the header.
    // This prevents it from covering the RESULT ACCESS text.
    const qrData = await createStudentQrCode(pin);
    const qrImage = await pdf.embedPng(qrData);

    const qrSize = 52;
    const qrX = x + cardWidth - qrSize - 13;
    const qrY = y + 76;

    page.drawRectangle({
      x: qrX - 3,
      y: qrY - 3,
      width: qrSize + 6,
      height: qrSize + 6,
      color: pdfColors.white,
      borderColor: pdfColors.border,
      borderWidth: 0.7,
    });

    page.drawImage(qrImage, {
      x: qrX,
      y: qrY,
      width: qrSize,
      height: qrSize,
    });

    // Combined academic information and PIN container.
    page.drawRectangle({
      x: x + 12,
      y: y + 10,
      width: cardWidth - 24,
      height: 61,
      color: pdfColors.light,
      borderColor: pdfColors.border,
      borderWidth: 0.6,
    });

    // Session and term row.
    page.drawRectangle({
      x: x + 12,
      y: y + 46,
      width: cardWidth - 24,
      height: 25,
      color: pdfColors.light,
    });

    drawPdfText(
      page,
      `SESSION: ${pin.session.name || sessionName}`,
      x + 18,
      y + 56,
      6,
      boldFont,
      pdfColors.navy,
      cardWidth / 2 - 20
    );

    drawPdfText(
      page,
      termLabel.toUpperCase(),
      x + cardWidth - 91,
      y + 56,
      6,
      boldFont,
      pdfColors.blue
    );

    // Confidential PIN area directly beneath the session row.
    page.drawRectangle({
      x: x + 12,
      y: y + 10,
      width: cardWidth - 24,
      height: 36,
      color: pdfColors.navy,
    });

    drawPdfText(
      page,
      "CONFIDENTIAL RESULT PIN",
      x + 20,
      y + 35,
      5.5,
      boldFont,
      pdfColors.cyan
    );

    drawPdfText(
      page,
      pin.pin,
      x + 20,
      y + 18,
      13,
      monoFont,
      pdfColors.white,
      cardWidth - 42
    );
  }

  const bytes = await pdf.save();

  const blob = new Blob([bytes as BlobPart], {
    type: "application/pdf",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;

  link.download = `RFA-Result-PINs-${cleanFilename(
    sessionName
  )}-${cleanFilename(termLabel)}.pdf`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function SectionTitle({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <div>
      <p
        className="text-[10px] font-extrabold uppercase tracking-[0.2em]"
        style={{ color: C.blue }}
      >
        {eyebrow}
      </p>

      <h2
        className="mt-1 text-lg font-bold tracking-tight"
        style={{ color: C.text }}
      >
        {title}
      </h2>

      {description && (
        <p className="mt-1 text-xs" style={{ color: C.muted }}>
          {description}
        </p>
      )}
    </div>
  );
}

function FormLabel({ children }: { children: React.ReactNode }) {
  return (
    <label
      className="mb-2 block text-xs font-bold"
      style={{ color: C.text }}
    >
      {children}
    </label>
  );
}

const inputClass =
  "w-full rounded-xl border bg-white px-3.5 py-3 text-sm outline-none transition focus:border-[#7A5038] focus:ring-4 focus:ring-[#7A5038]/10";

const inputStyle = {
  borderColor: C.border,
  color: C.text,
};

export default function ResultPinsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [resultPins, setResultPins] = useState<ResultPin[]>([]);

  const [sessionId, setSessionId] = useState("");
  const [term, setTerm] = useState("FIRST");

  const [mode, setMode] = useState<GenerationMode>("student");
  const [studentId, setStudentId] = useState("");
  const [classId, setClassId] = useState("");
  const [maxUses, setMaxUses] = useState("5");

  const [studentSearch, setStudentSearch] = useState("");
  const [pinSearch, setPinSearch] = useState("");
  const [classSearch, setClassSearch] = useState("");
  const [selectedClass, setSelectedClass] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingPinId, setExportingPinId] = useState<string | null>(
    null
  );

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadData() {
    try {
      setLoading(true);
      setError("");

      const [
        studentsResponse,
        sessionsResponse,
        classesResponse,
      ] = await Promise.all([
        fetch("/api/admin/students"),
        fetch("/api/admin/sessions"),
        fetch("/api/admin/result-pins/classes"),
      ]);

      const [studentsData, sessionsData, classesData] =
        await Promise.all([
          studentsResponse.json(),
          sessionsResponse.json(),
          classesResponse.json(),
        ]);

      if (!studentsResponse.ok || !studentsData.success) {
        throw new Error(
          studentsData.error || "Failed to load students."
        );
      }

      if (!sessionsResponse.ok || !sessionsData.success) {
        throw new Error(
          sessionsData.error || "Failed to load sessions."
        );
      }

      if (!classesResponse.ok || !classesData.success) {
        throw new Error(
          classesData.error || "Failed to load classes."
        );
      }

      setStudents(studentsData.students || []);
      setSessions(sessionsData.sessions || []);
      setClasses(classesData.classes || []);

      const currentSession =
        sessionsData.sessions?.find(
          (item: AcademicSession) => item.isCurrent
        ) || sessionsData.sessions?.[0];

      if (currentSession) {
        setSessionId(currentSession.id);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load page data."
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadPins() {
    if (!sessionId) {
      setResultPins([]);
      return;
    }

    try {
      const response = await fetch(
        `/api/admin/result-pins?sessionId=${encodeURIComponent(
          sessionId
        )}&term=${encodeURIComponent(term)}`
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Failed to load result PINs."
        );
      }

      setResultPins(data.resultPins || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load result PINs."
      );
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    loadPins();
  }, [sessionId, term]);

  async function generatePins() {
    try {
      setGenerating(true);
      setError("");
      setMessage("");

      const response = await fetch("/api/admin/result-pins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: mode === "student" ? studentId : undefined,
          classId: mode === "class" ? classId : undefined,
          sessionId,
          term,
          mode,
          maxUses: Number(maxUses) || 5,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to generate PINs.");
      }

      setMessage(
        `Done. ${data.createdCount} new PIN${
          data.createdCount === 1 ? "" : "s"
        } generated${
          data.existingCount
            ? `; ${data.existingCount} existing PIN${
                data.existingCount === 1 ? "" : "s"
              } kept.`
            : "."
        }`
      );

      await loadPins();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to generate PINs."
      );
    } finally {
      setGenerating(false);
    }
  }

  async function togglePin(pin: ResultPin) {
    try {
      setError("");
      setMessage("");

      const response = await fetch("/api/admin/result-pins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: pin.id,
          isActive: !pin.isActive,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to update PIN.");
      }

      setMessage(
        pin.isActive
          ? "The PIN has been deactivated."
          : "The PIN has been activated."
      );

      await loadPins();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to update PIN."
      );
    }
  }

  const selectedSession = sessions.find(
    (item) => item.id === sessionId
  );

  const termLabel =
    terms.find((item) => item.value === term)?.label ||
    "First Term";

  const filteredPins = useMemo(() => {
    const query = pinSearch.trim().toLowerCase();

    return resultPins.filter((pin) => {
      if (!query) return true;

      return (
        pin.pin.toLowerCase().includes(query) ||
        pin.student.admissionNo.toLowerCase().includes(query) ||
        studentName(pin.student).toLowerCase().includes(query) ||
        getClassLabel(pin).toLowerCase().includes(query)
      );
    });
  }, [resultPins, pinSearch]);

  const activePins = filteredPins.filter((pin) => pin.isActive);

  const displayedPins = useMemo(() => {
    if (selectedClass === "ALL") return filteredPins;

    if (selectedClass === "UNASSIGNED") {
      return filteredPins.filter((pin) => !getPinClass(pin));
    }

    return filteredPins.filter(
      (pin) => getPinClass(pin)?.id === selectedClass
    );
  }, [filteredPins, selectedClass]);

  const groupedClasses = useMemo(() => {
    const groups = new Map<string, number>();

    filteredPins.forEach((pin) => {
      const item = getPinClass(pin);
      const key = item?.id || "UNASSIGNED";

      groups.set(key, (groups.get(key) || 0) + 1);
    });

    return groups;
  }, [filteredPins]);

  const filteredStudents = students.filter((student) => {
    if (!student.isActive) return false;

    const query = studentSearch.trim().toLowerCase();

    return (
      !query ||
      student.admissionNo.toLowerCase().includes(query) ||
      studentName(student).toLowerCase().includes(query)
    );
  });

  const filteredClasses = classes.filter((item) => {
    const query = classSearch.trim().toLowerCase();

    return !query || className(item).toLowerCase().includes(query);
  });

  async function downloadPdf(pins: ResultPin[], single = false) {
    if (!pins.length) {
      setError("There are no active PINs to download.");
      return;
    }

    try {
      setError("");
      setMessage("");

      if (single) {
        setExportingPinId(pins[0].id);
      } else {
        setExporting(true);
      }

      await generatePinPdf(
        pins,
        selectedSession?.name || "Academic-Session",
        termLabel
      );

      setMessage(
        single
          ? "The scratch card PDF has been generated."
          : `${pins.length} scratch cards have been exported to PDF.`
      );
    } catch (err) {
      console.error("PDF generation error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Could not generate the PDF file."
      );
    } finally {
      setExporting(false);
      setExportingPinId(null);
    }
  }

  const totalPins = resultPins.length;
  const activeCount = resultPins.filter(
    (pin) => pin.isActive
  ).length;
  const inactiveCount = totalPins - activeCount;

  if (loading) {
    return (
      <main
        className="flex min-h-screen items-center justify-center p-6"
        style={{ background: C.background }}
      >
        <div
          className="rounded-2xl border bg-white px-10 py-9 text-center shadow-sm"
          style={{ borderColor: C.border }}
        >
          <div
            className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-[3px] border-t-transparent"
            style={{
              borderColor: C.blue,
              borderTopColor: "transparent",
            }}
          />

          <p className="text-sm font-semibold" style={{ color: C.text }}>
            Loading Result PIN management...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main
      className="min-h-screen"
      style={{
        background:
          "radial-gradient(circle at 8% 0%, rgba(200,168,120,0.22), transparent 28%), radial-gradient(circle at 95% 18%, rgba(122,80,56,0.10), transparent 25%), #F7F1E7",
        color: C.text,
      }}
    >
      <header
        className="sticky top-0 z-30 flex min-h-[76px] items-center justify-between border-b px-5 py-3 sm:px-8 lg:px-10"
        style={{
          background: "rgba(255,252,247,0.82)",
          borderColor: C.border,
          backdropFilter: "blur(18px)",
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-lg"
            style={{
              background: `linear-gradient(135deg, ${C.blue}, ${C.navy})`,
            }}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-6 w-6"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <rect x="4" y="3" width="16" height="18" rx="3" />
              <path d="M8 8h8M8 12h8M8 16h4" />
            </svg>
          </div>

          <div>
            <p
              className="text-[10px] font-extrabold uppercase tracking-[0.17em]"
              style={{ color: C.muted }}
            >
              Rising Foundation Academy
            </p>

            <h2
              className="text-base font-bold tracking-tight"
              style={{ color: C.navy }}
            >
              Result PIN Management
            </h2>
          </div>
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-full text-xs font-extrabold text-white"
            style={{ background: C.navy }}
          >
            AD
          </div>

          <div>
            <p className="text-xs font-bold">Admin</p>
            <p className="text-[10px]" style={{ color: C.muted }}>
              Administrator
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-7 px-4 py-7 sm:px-7 lg:px-10 lg:py-10">
        <section
          className="relative overflow-hidden rounded-[26px] p-6 text-white shadow-xl sm:p-9"
          style={{
            background: `linear-gradient(115deg, ${C.navy} 0%, ${C.navyLight} 58%, #7A5038 100%)`,
          }}
        >
          <div
            className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full opacity-20 blur-3xl"
            style={{ background: C.cyan }}
          />

          <div
            className="pointer-events-none absolute -bottom-32 right-1/3 h-64 w-64 rounded-full opacity-20 blur-3xl"
            style={{ background: C.blue }}
          />

          <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: C.cyan }}
                />

                <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-white/90">
                  Academic Access Control
                </span>
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
                Result Access Cards
              </h1>

              <p className="mt-3 max-w-xl text-sm leading-6 text-white/70">
                Generate, manage and securely distribute student
                result access PINs with individually identifiable
                student QR codes.
              </p>
            </div>

            <div className="relative flex items-center gap-3 self-start rounded-2xl border border-white/15 bg-white/10 px-5 py-4 backdrop-blur-md md:self-center">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-xl"
                style={{ background: "rgba(200,168,120,0.18)" }}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-6 w-6"
                  stroke={C.cyan}
                  strokeWidth="1.8"
                >
                  <path d="M12 3 4 6v5c0 5 3.5 8 8 10 4.5-2 8-5 8-10V6l-8-3Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                  Security
                </p>

                <p className="text-sm font-bold text-white">
                  Protected Access
                </p>
              </div>
            </div>
          </div>
        </section>

        {error && (
          <div
            className="flex items-start gap-3 rounded-2xl border px-4 py-4 text-sm"
            style={{
              background: C.redBg,
              borderColor: "#F5C9CD",
              color: C.red,
            }}
          >
            <span className="font-bold">!</span>
            <p>{error}</p>
          </div>
        )}

        {message && (
          <div
            className="flex items-start gap-3 rounded-2xl border px-4 py-4 text-sm"
            style={{
              background: C.greenBg,
              borderColor: "#BDE8D6",
              color: C.green,
            }}
          >
            <span className="font-bold">✓</span>
            <p>{message}</p>
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: "Total PINs",
              value: totalPins,
              icon: "▤",
              color: C.blue,
            },
            {
              label: "Active PINs",
              value: activeCount,
              icon: "✓",
              color: C.green,
            },
            {
              label: "Inactive PINs",
              value: inactiveCount,
              icon: "⊘",
              color: C.orange,
            },
            {
              label: "Classes with PINs",
              value: groupedClasses.size,
              icon: "▦",
              color: C.cyan,
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border p-4 shadow-sm backdrop-blur-xl transition hover:-translate-y-0.5 hover:shadow-md sm:p-5"
              style={{
                borderColor: "rgba(200,168,120,0.55)",
                background: "rgba(255,252,247,0.76)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <p
                  className="text-[11px] font-bold"
                  style={{ color: C.muted }}
                >
                  {item.label}
                </p>

                <span
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-base font-bold"
                  style={{
                    background: `${item.color}15`,
                    color: item.color,
                  }}
                >
                  {item.icon}
                </span>
              </div>

              <p
                className="mt-3 text-3xl font-extrabold tracking-tight"
                style={{ color: C.navy }}
              >
                {item.value.toLocaleString()}
              </p>
            </div>
          ))}
        </section>

        <section
          className="overflow-hidden rounded-[24px] border shadow-[0_14px_45px_rgba(74,44,32,0.07)] backdrop-blur-xl"
          style={{
            borderColor: "rgba(200,168,120,0.55)",
            background: "rgba(255,252,247,0.78)",
          }}
        >
          <div
            className="flex flex-col justify-between gap-3 border-b px-5 py-5 sm:flex-row sm:items-center sm:px-7"
            style={{ borderColor: C.border }}
          >
            <SectionTitle
              eyebrow="01 / PIN generation"
              title="Generate Result Access PINs"
              description="Configure the academic period and choose the students who need access."
            />

            <span
              className="w-fit rounded-full px-3 py-1.5 text-[10px] font-bold"
              style={{
                background: C.blueLight,
                color: C.blue,
              }}
            >
              15-DIGIT SECURITY PIN
            </span>
          </div>

          <div className="grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-4 sm:p-7">
            <div>
              <FormLabel>Academic Session</FormLabel>

              <select
                value={sessionId}
                onChange={(event) => setSessionId(event.target.value)}
                className={inputClass}
                style={inputStyle}
              >
                {sessions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.isCurrent ? " (Current)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <FormLabel>Academic Term</FormLabel>

              <select
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                className={inputClass}
                style={inputStyle}
              >
                {terms.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <FormLabel>Generate For</FormLabel>

              <select
                value={mode}
                onChange={(event) => {
                  setMode(event.target.value as GenerationMode);
                  setStudentId("");
                  setClassId("");
                }}
                className={inputClass}
                style={inputStyle}
              >
                <option value="student">Individual Student</option>
                <option value="class">Entire Class</option>
                <option value="all">All Students</option>
              </select>
            </div>

            <div>
              <FormLabel>Maximum Uses</FormLabel>

              <input
                type="number"
                min="1"
                max="99"
                value={maxUses}
                onChange={(event) => setMaxUses(event.target.value)}
                className={inputClass}
                style={inputStyle}
              />
            </div>

            {mode === "student" && (
              <div className="sm:col-span-2 lg:col-span-4">
                <FormLabel>Find Student</FormLabel>

                <input
                  type="search"
                  value={studentSearch}
                  onChange={(event) =>
                    setStudentSearch(event.target.value)
                  }
                  placeholder="Search by admission number or student name..."
                  className={inputClass}
                  style={inputStyle}
                />

                <select
                  value={studentId}
                  onChange={(event) =>
                    setStudentId(event.target.value)
                  }
                  className={`${inputClass} mt-3`}
                  style={inputStyle}
                >
                  <option value="">Select a student</option>

                  {filteredStudents.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.admissionNo} — {studentName(student)}
                    </option>
                  ))}
                </select>

                <p
                  className="mt-2 text-[11px]"
                  style={{ color: C.muted }}
                >
                  {filteredStudents.length} matching active students
                </p>
              </div>
            )}

            {mode === "class" && (
              <div className="sm:col-span-2 lg:col-span-4">
                <FormLabel>Select Class</FormLabel>

                <input
                  type="search"
                  value={classSearch}
                  onChange={(event) =>
                    setClassSearch(event.target.value)
                  }
                  placeholder="Search classes..."
                  className={inputClass}
                  style={inputStyle}
                />

                <select
                  value={classId}
                  onChange={(event) =>
                    setClassId(event.target.value)
                  }
                  className={`${inputClass} mt-3`}
                  style={inputStyle}
                >
                  <option value="">Select a class</option>

                  {filteredClasses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {className(item)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {mode === "all" && (
              <div
                className="flex items-center gap-3 rounded-xl p-4 sm:col-span-2 lg:col-span-4"
                style={{ background: C.blueLight }}
              >
                <span className="text-xl" style={{ color: C.blue }}>
                  ✓
                </span>

                <div>
                  <p
                    className="text-xs font-bold"
                    style={{ color: C.navy }}
                  >
                    Generate for all active students
                  </p>

                  <p
                    className="mt-1 text-[11px]"
                    style={{ color: C.muted }}
                  >
                    Existing PINs will be preserved. Only missing PINs
                    will be generated.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div
            className="flex flex-col gap-3 border-t px-5 py-5 sm:flex-row sm:items-center sm:px-7"
            style={{
              background: "rgba(247,241,231,0.82)",
              borderColor: C.border,
            }}
          >
            <button
              type="button"
              onClick={generatePins}
              disabled={
                generating ||
                !sessionId ||
                (mode === "student" && !studentId) ||
                (mode === "class" && !classId)
              }
              className="rounded-xl px-6 py-3 text-sm font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                background: `linear-gradient(110deg, ${C.blue}, ${C.navy})`,
              }}
            >
              {generating
                ? "Generating PINs..."
                : mode === "student"
                  ? "+ Generate Student PIN"
                  : mode === "class"
                    ? "+ Generate Class PINs"
                    : "+ Generate PINs for All Students"}
            </button>

            <button
              type="button"
              onClick={() => downloadPdf(activePins)}
              disabled={activePins.length === 0 || exporting}
              className="rounded-xl border bg-white px-6 py-3 text-sm font-bold transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                borderColor: C.border,
                color: C.navy,
              }}
            >
              {exporting
                ? "Preparing PDF..."
                : `↓ Download Active Cards (${activePins.length})`}
            </button>
          </div>
        </section>

        <section
          className="overflow-hidden rounded-[24px] border shadow-[0_14px_45px_rgba(74,44,32,0.07)] backdrop-blur-xl"
          style={{
            borderColor: "rgba(200,168,120,0.55)",
            background: "rgba(255,252,247,0.78)",
          }}
        >
          <div
            className="border-b px-5 py-5 sm:px-7"
            style={{ borderColor: C.border }}
          >
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <SectionTitle
                eyebrow="02 / Access records"
                title="Generated Scratch Cards"
                description={`${selectedSession?.name || "Selected session"} · ${termLabel}`}
              />

              <span
                className="w-fit rounded-full px-3 py-2 text-xs font-bold"
                style={{
                  background: C.blueLight,
                  color: C.blue,
                }}
              >
                {resultPins.length} RECORDS
              </span>
            </div>

            <div className="relative mt-5">
              <svg
                viewBox="0 0 24 24"
                className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                fill="none"
                stroke={C.muted}
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m16 16 4 4" />
              </svg>

              <input
                type="search"
                value={pinSearch}
                onChange={(event) => setPinSearch(event.target.value)}
                placeholder="Search admission number, student, PIN or class..."
                className={`${inputClass} pl-10`}
                style={inputStyle}
              />
            </div>
          </div>

          <div
            className="border-b px-5 py-4 sm:px-7"
            style={{ borderColor: C.border }}
          >
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedClass("ALL")}
                className="rounded-full px-4 py-2 text-[11px] font-bold transition"
                style={
                  selectedClass === "ALL"
                    ? {
                        background: C.navy,
                        color: C.white,
                      }
                    : {
                        background: C.background,
                        color: C.muted,
                      }
                }
              >
                All Classes ({filteredPins.length})
              </button>

              {classes.map((item) => {
                const count = groupedClasses.get(item.id) || 0;

                if (!count) return null;

                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => setSelectedClass(item.id)}
                    className="rounded-full px-4 py-2 text-[11px] font-bold transition"
                    style={
                      selectedClass === item.id
                        ? {
                            background: C.navy,
                            color: C.white,
                          }
                        : {
                            background: C.background,
                            color: C.muted,
                          }
                    }
                  >
                    {className(item)} ({count})
                  </button>
                );
              })}

              {(groupedClasses.get("UNASSIGNED") || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedClass("UNASSIGNED")}
                  className="rounded-full px-4 py-2 text-[11px] font-bold"
                  style={
                    selectedClass === "UNASSIGNED"
                      ? {
                          background: C.navy,
                          color: C.white,
                        }
                      : {
                          background: C.background,
                          color: C.muted,
                        }
                  }
                >
                  Unassigned ({groupedClasses.get("UNASSIGNED")})
                </button>
              )}
            </div>
          </div>

          {displayedPins.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-2xl"
                style={{
                  background: C.blueLight,
                  color: C.blue,
                }}
              >
                ▤
              </div>

              <h3
                className="mt-4 text-base font-bold"
                style={{ color: C.navy }}
              >
                No scratch cards found
              </h3>

              <p
                className="mx-auto mt-2 max-w-sm text-xs leading-5"
                style={{ color: C.muted }}
              >
                Try another search or generate PINs for the selected
                academic session and term.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead style={{ background: "#F4EBDD" }}>
                  <tr>
                    {[
                      "Student",
                      "Admission No.",
                      "Class",
                      "Result PIN",
                      "Usage",
                      "Status",
                      "Actions",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="border-b px-5 py-4 text-[10px] font-extrabold uppercase tracking-wider"
                        style={{
                          borderColor: C.border,
                          color: C.muted,
                        }}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {displayedPins.map((pin) => (
                    <tr
                      key={pin.id}
                      className="transition hover:bg-slate-50"
                    >
                      <td
                        className="border-b px-5 py-4"
                        style={{ borderColor: C.border }}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[10px] font-extrabold"
                            style={{
                              background: C.blueLight,
                              color: C.blue,
                            }}
                          >
                            {getInitials(studentName(pin.student))}
                          </div>

                          <span
                            className="whitespace-nowrap text-xs font-bold"
                            style={{ color: C.text }}
                          >
                            {studentName(pin.student)}
                          </span>
                        </div>
                      </td>

                      <td
                        className="border-b px-5 py-4 text-xs font-semibold"
                        style={{
                          borderColor: C.border,
                          color: C.muted,
                        }}
                      >
                        {pin.student.admissionNo}
                      </td>

                      <td
                        className="border-b px-5 py-4 text-xs"
                        style={{
                          borderColor: C.border,
                          color: C.muted,
                        }}
                      >
                        {getClassLabel(pin)}
                      </td>

                      <td
                        className="border-b px-5 py-4"
                        style={{ borderColor: C.border }}
                      >
                        <span
                          className="rounded-lg px-3 py-2 font-mono text-xs font-bold tracking-wider"
                          style={{
                            background: "#F1E7D8",
                            color: C.navy,
                          }}
                        >
                          {pin.pin}
                        </span>
                      </td>

                      <td
                        className="border-b px-5 py-4 text-xs font-semibold"
                        style={{
                          borderColor: C.border,
                          color: C.text,
                        }}
                      >
                        {pin.usedCount} / {pin.maxUses}
                      </td>

                      <td
                        className="border-b px-5 py-4"
                        style={{ borderColor: C.border }}
                      >
                        <span
                          className="rounded-full px-3 py-1.5 text-[10px] font-bold"
                          style={
                            pin.isActive
                              ? {
                                  background: C.greenBg,
                                  color: C.green,
                                }
                              : {
                                  background: C.redBg,
                                  color: C.red,
                                }
                          }
                        >
                          {pin.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td
                        className="border-b px-5 py-4"
                        style={{ borderColor: C.border }}
                      >
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={
                              !pin.isActive ||
                              exportingPinId === pin.id
                            }
                            onClick={() => downloadPdf([pin], true)}
                            className="rounded-lg px-3 py-2 text-[11px] font-bold transition disabled:opacity-40"
                            style={{
                              background: C.blueLight,
                              color: C.blue,
                            }}
                          >
                            {exportingPinId === pin.id
                              ? "..."
                              : "PDF"}
                          </button>

                          <button
                            type="button"
                            onClick={() => togglePin(pin)}
                            className="text-[11px] font-bold transition hover:underline"
                            style={{
                              color: pin.isActive ? C.red : C.green,
                            }}
                          >
                            {pin.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div
            className="flex flex-col justify-between gap-2 border-t px-5 py-4 sm:flex-row sm:items-center sm:px-7"
            style={{
              background: "rgba(247,241,231,0.82)",
              borderColor: C.border,
            }}
          >
            <p className="text-[11px]" style={{ color: C.muted }}>
              Showing {displayedPins.length} of {resultPins.length} records
            </p>

            <p className="text-[10px] font-medium" style={{ color: C.muted }}>
              Only active PINs can be exported.
            </p>
          </div>
        </section>

        <section
          className="flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center"
          style={{
            background: "rgba(241,231,216,0.82)",
            borderColor: "#DCCBB4",
          }}
        >
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl"
            style={{
              background: C.white,
              color: C.blue,
            }}
          >
            ✓
          </div>

          <div>
            <h3 className="text-sm font-bold" style={{ color: C.navy }}>
              Secure Student Identification
            </h3>

            <p className="mt-1 text-xs leading-5" style={{ color: C.muted }}>
              Each scratch card contains a QR code that opens the
              student's Verify Result page with the correct academic
              session and term selected. The PIN is prefilled into a
              hidden password field. Keep printed scratch cards
              confidential because anyone with access to a card can
              scan its QR code. Deactivated PINs remain in the records
              and can be activated again.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}