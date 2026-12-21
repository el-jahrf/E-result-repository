"use client";

import { signOut } from "next-auth/react";

type LogoutButtonProps = {
  className?: string;
  children?: React.ReactNode;
};

export default function LogoutButton({
  className,
  children = "Logout",
}: LogoutButtonProps) {
  return (
    <button
      type="button"
      onClick={() => signOut({ redirectTo: "/" })}
      className={className}
    >
      {children}
    </button>
  );
}