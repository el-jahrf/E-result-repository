"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";

type Props = {
  initialSignature: string | null;
};

type ApiResponse = {
  error?: string;
  message?: string;
};

export default function TeacherSettingsForm({
  initialSignature,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const hasDrawnRef = useRef(false);

  const [hasSignature, setHasSignature] = useState(
    Boolean(initialSignature),
  );

  const [signatureLoading, setSignatureLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [signatureMessage, setSignatureMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [signatureError, setSignatureError] = useState(false);
  const [passwordError, setPasswordError] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !initialSignature) return;

    const image = new Image();

    image.onload = () => {
      const context = canvas.getContext("2d");

      if (!context) return;

      context.clearRect(0, 0, canvas.width, canvas.height);

      const scale = Math.min(
        (canvas.width - 40) / image.width,
        (canvas.height - 40) / image.height,
      );

      const width = image.width * scale;
      const height = image.height * scale;

      const x = (canvas.width - width) / 2;
      const y = (canvas.height - height) / 2;

      context.drawImage(image, x, y, width, height);

      hasDrawnRef.current = true;
      setHasSignature(true);
    };

    image.onerror = () => {
      setSignatureMessage(
        "Your previous signature could not be displayed. You can draw a new one below.",
      );
      setSignatureError(true);
    };

    image.src = initialSignature;
  }, [initialSignature]);

  const getPosition = useCallback(
    (event: PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;

      if (!canvas) return null;

      const rect = canvas.getBoundingClientRect();

      return {
        x: ((event.clientX - rect.left) / rect.width) * canvas.width,
        y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      };
    },
    [],
  );

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const position = getPosition(event);

    if (!canvas || !position) return;

    const context = canvas.getContext("2d");

    if (!context) return;

    event.preventDefault();

    canvas.setPointerCapture(event.pointerId);

    drawingRef.current = true;
    hasDrawnRef.current = true;

    context.beginPath();
    context.moveTo(position.x, position.y);
    context.lineWidth = 4;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#2B211C";
    context.lineTo(position.x + 0.1, position.y + 0.1);
    context.stroke();

    setHasSignature(true);
    setSignatureMessage("");
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;

    const canvas = canvasRef.current;
    const position = getPosition(event);

    if (!canvas || !position) return;

    const context = canvas.getContext("2d");

    if (!context) return;

    event.preventDefault();

    context.lineTo(position.x, position.y);
    context.stroke();
  }

  function handlePointerUp() {
    drawingRef.current = false;
  }

  function clearCanvas() {
    const canvas = canvasRef.current;

    if (!canvas) return;

    const context = canvas.getContext("2d");

    if (!context) return;

    context.clearRect(0, 0, canvas.width, canvas.height);

    hasDrawnRef.current = false;
    setHasSignature(false);
    setSignatureMessage("");
    setSignatureError(false);
  }

  async function saveSignature() {
    const canvas = canvasRef.current;

    if (!canvas || !hasDrawnRef.current) {
      setSignatureMessage("Please draw your signature first.");
      setSignatureError(true);
      return;
    }

    setSignatureLoading(true);
    setSignatureMessage("");
    setSignatureError(false);

    try {
      const signatureData = canvas.toDataURL("image/png");

      const response = await fetch("/api/teacher/settings/signature", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          signatureData,
        }),
      });

      const data = (await response.json()) as ApiResponse;

      if (!response.ok) {
        throw new Error(data.error || "Unable to save signature.");
      }

      setHasSignature(true);
      setSignatureMessage(
        "Your signature has been saved successfully. It has also been updated on your existing results.",
      );
    } catch (error) {
      setSignatureError(true);
      setSignatureMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while saving your signature.",
      );
    } finally {
      setSignatureLoading(false);
    }
  }

  async function removeSignature() {
    if (
      !window.confirm(
        "Are you sure you want to remove your saved signature?",
      )
    ) {
      return;
    }

    setSignatureLoading(true);
    setSignatureMessage("");
    setSignatureError(false);

    try {
      const response = await fetch("/api/teacher/settings/signature", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          signatureData: null,
        }),
      });

      const data = (await response.json()) as ApiResponse;

      if (!response.ok) {
        throw new Error(data.error || "Unable to remove signature.");
      }

      clearCanvas();

      setSignatureMessage(
        "Your signature has been removed from your account and existing results.",
      );
    } catch (error) {
      setSignatureError(true);
      setSignatureMessage(
        error instanceof Error
          ? error.message
          : "Unable to remove your signature.",
      );
    } finally {
      setSignatureLoading(false);
    }
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setPasswordMessage("");
    setPasswordError(false);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError(true);
      setPasswordMessage("Please complete all password fields.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError(true);
      setPasswordMessage(
        "Your new password must contain at least 8 characters.",
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError(true);
      setPasswordMessage("The new passwords do not match.");
      return;
    }

    setPasswordLoading(true);

    try {
      const response = await fetch("/api/teacher/settings/password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });

      const data = (await response.json()) as ApiResponse;

      if (!response.ok) {
        throw new Error(data.error || "Unable to change password.");
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      setPasswordMessage("Your password has been changed successfully.");
    } catch (error) {
      setPasswordError(true);
      setPasswordMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while changing your password.",
      );
    } finally {
      setPasswordLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#C8A878] bg-white p-5 shadow-sm sm:p-6">
        <div>
          <h2 className="text-xl font-bold text-[#4A2C20]">
            My Signature
          </h2>

          <p className="mt-2 text-sm leading-6 text-[#806B5D]">
            Draw your signature in the box below. Your saved signature will
            automatically appear on results you have entered, including
            previously published results.
          </p>
        </div>

        <div className="mt-5 overflow-hidden rounded-xl border-2 border-dashed border-[#C8A878] bg-[#FFFEFC]">
          <canvas
            ref={canvasRef}
            width={900}
            height={260}
            className="block h-auto min-h-[150px] w-full touch-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerUp}
          />
        </div>

        <p className="mt-2 text-xs text-[#9A806C]">
          Use your mouse, touchpad or finger to draw your signature.
        </p>

        {signatureMessage && (
          <div
            className={`mt-4 rounded-lg p-3 text-sm ${
              signatureError
                ? "bg-red-50 text-red-700"
                : "bg-green-50 text-green-700"
            }`}
          >
            {signatureMessage}
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={saveSignature}
            disabled={signatureLoading || !hasDrawnRef.current}
            className="rounded-lg bg-[#4A2C20] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#65412F] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {signatureLoading ? "Please wait..." : "Save Signature"}
          </button>

          <button
            type="button"
            onClick={clearCanvas}
            disabled={signatureLoading}
            className="rounded-lg border border-[#C8A878] px-5 py-3 text-sm font-semibold text-[#4A2C20] transition hover:bg-[#F7F1E7] disabled:opacity-50"
          >
            Clear Drawing
          </button>

          {hasSignature && (
            <button
              type="button"
              onClick={removeSignature}
              disabled={signatureLoading}
              className="rounded-lg border border-red-200 px-5 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
            >
              Remove Saved Signature
            </button>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-[#C8A878] bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-xl font-bold text-[#4A2C20]">
          Change Password
        </h2>

        <p className="mt-2 text-sm text-[#806B5D]">
          Change your account password. Your new password must contain at
          least 8 characters.
        </p>

        <form onSubmit={changePassword} className="mt-5 space-y-4">
          <div>
            <label className="mb-2 block text-sm font-semibold text-[#4A2C20]">
              Current Password
            </label>

            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="w-full rounded-lg border border-[#C8A878] bg-white px-4 py-3 text-sm outline-none focus:border-[#4A2C20] focus:ring-2 focus:ring-[#C8A878]/30"
              placeholder="Enter your current password"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-[#4A2C20]">
              New Password
            </label>

            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="w-full rounded-lg border border-[#C8A878] bg-white px-4 py-3 text-sm outline-none focus:border-[#4A2C20] focus:ring-2 focus:ring-[#C8A878]/30"
              placeholder="Enter your new password"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-[#4A2C20]">
              Confirm New Password
            </label>

            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="w-full rounded-lg border border-[#C8A878] bg-white px-4 py-3 text-sm outline-none focus:border-[#4A2C20] focus:ring-2 focus:ring-[#C8A878]/30"
              placeholder="Confirm your new password"
            />
          </div>

          {passwordMessage && (
            <div
              className={`rounded-lg p-3 text-sm ${
                passwordError
                  ? "bg-red-50 text-red-700"
                  : "bg-green-50 text-green-700"
              }`}
            >
              {passwordMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={passwordLoading}
            className="rounded-lg bg-[#4A2C20] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#65412F] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {passwordLoading ? "Changing Password..." : "Update Password"}
          </button>
        </form>
      </section>
    </div>
  );
}