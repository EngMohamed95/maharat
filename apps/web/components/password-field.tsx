"use client";
import { useText } from "./ui";

import { useId, useState, type ComponentPropsWithoutRef } from "react";

type Props = Omit<ComponentPropsWithoutRef<"input">, "type" | "id"> & {
  label: string;
  wrapperClassName?: string;
};

export function PasswordField({ label, wrapperClassName, className, ...props }: Props) {
  const tx = useText();
  const id = useId();
  const [visible, setVisible] = useState(false);
  const action = visible ? tx("إخفاء كلمة المرور", "Hide password") : tx("إظهار كلمة المرور", "Show password");

  return (
    <div className={wrapperClassName}>
      <label id={id + "-label"} htmlFor={id}>
        {label}
      </label>
      <div className="relative mt-2">
        <input
          {...props}
          id={id}
          type={visible ? "text" : "password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={className + " !mt-0 block !pl-12 [&::-ms-reveal]:hidden"}
        />
        <button
          type="button"
          aria-label={action}
          aria-describedby={id + "-label"}
          aria-controls={id}
          title={action}
          disabled={props.disabled}
          onClick={() => setVisible((show) => !show)}
          onMouseDown={(event) => event.preventDefault()}
          className="absolute inset-y-0 left-0 grid w-11 place-items-center rounded-xl text-ink/70 hover:text-teal focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal"
        >
          <svg
            aria-hidden="true"
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {visible ? (
              <>
                <path d="M3 3l18 18M9.8 5.3A10 10 0 0 1 12 5c6.5 0 10 7 10 7a19 19 0 0 1-3 4M6.2 6.2A19 19 0 0 0 2 12s3.5 7 10 7c1.9 0 3.5-.6 4.9-1.5" />
                <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
              </>
            ) : (
              <>
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
              </>
            )}
          </svg>
        </button>
      </div>
    </div>
  );
}
