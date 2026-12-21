"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Term = "FIRST" | "SECOND" | "THIRD";

interface PinVerificationFormProps {
  sessionId: string;
  term: Term;
}

function formatPin(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 15);

  return digits.match(/.{1,4}/g)?.join("-") ?? "";
}

export default function PinVerificationForm({
  sessionId,
  term,
}: PinVerificationFormProps) {
  const router = useRouter();

  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [prefilled, setPrefilled] = useState(false);

  // Recover the PIN saved when the student scanned the QR code.
  useEffect(() => {
    try {
      const savedPin = sessionStorage.getItem(
        "rfa_result_pin_handoff",
      );

      // Also support a direct QR scan when the student is already logged in.
      const hashParams = new URLSearchParams(
        window.location.hash.slice(1),
      );

      const scannedPin = hashParams.get("pin");
      const recoveredPin = savedPin || scannedPin;

      if (recoveredPin) {
        setPin(formatPin(recoveredPin));
        setPrefilled(true);

        // Remove the temporary PIN after recovering it.
        sessionStorage.removeItem("rfa_result_pin_handoff");
      }

      // Remove any PIN fragment from the visible address bar.
      if (window.location.hash) {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
      }
    } catch (error) {
      console.error(
        "Could not recover scratch-card QR information:",
        error,
      );
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const digits = pin.replace(/\D/g, "");

    if (digits.length !== 15) {
      setError("Please enter your complete 15-digit result PIN.");
      return;
    }

    if (!sessionId || !term) {
      setError("Please select an academic session and term.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/student/result-pin/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          pin: digits,
          sessionId,
          term,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setError(data.error || "Unable to verify your result PIN.");
        return;
      }

      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-4">
      <div>
        <label
          htmlFor="resultPin"
          className="mb-2 block text-sm font-semibold text-[#4A2C20]"
        >
          Result PIN
        </label>

        <input
          id="resultPin"
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          value={pin}
          onChange={(event) => {
            setPin(formatPin(event.target.value));
            setPrefilled(false);
          }}
          placeholder="XXXX-XXXX-XXXX-XXX"
          maxLength={18}
          className="w-full rounded-xl border border-[#C8A878] bg-white px-4 py-3 text-center text-lg font-semibold tracking-widest text-[#2B211C] outline-none placeholder:text-sm placeholder:font-normal placeholder:tracking-normal focus:border-[#4A2C20] focus:ring-2 focus:ring-[#C8A878]/40"
        />

        {prefilled && (
          <p className="mt-2 text-center text-xs font-medium text-green-700">
            Scratch card PIN loaded successfully.
          </p>
        )}
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading || !sessionId}
        className="w-full rounded-xl bg-[#4A2C20] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#7A5038] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Verifying PIN..." : "VIEW RESULT"}
      </button>
    </form>
  );
}