"use client";

import { useEffect, useRef, useState } from "react";
import { SystemIcon } from "@repo/icons";
import { Input, type InputProps } from "./input";
import { Button } from "./button";
import { Tooltip } from "./tooltip";

export function CopyInput({
  value,
  copyLabel,
  ...props
}: Omit<InputProps, "value" | "rightIcon"> & {
  value: string;
  copyLabel: string;
}) {
  const [feedback, setFeedback] = useState("");
  const feedbackTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (feedbackTimeout.current) clearTimeout(feedbackTimeout.current); }, []);
  const showFeedback = (message: string) => {
    if (feedbackTimeout.current) clearTimeout(feedbackTimeout.current);
    setFeedback(message);
    feedbackTimeout.current = setTimeout(() => setFeedback(""), 2500);
  };
  return (
    <div className="space-y-1">
      <Input
        {...props}
        value={value}
        className={`pr-12 ${props.className ?? ""}`}
        rightIcon={
          <Tooltip content={copyLabel}><Button
            type="button"
            variant="ghost"
            size="sm"
            className="pointer-events-auto size-8 p-0"
            aria-label={copyLabel}
            disabled={props.disabled || !value}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(value);
                showFeedback("Copiado al portapapeles.");
              } catch {
                showFeedback("No se pudo copiar. Seleccioná el texto y copialo manualmente.");
              }
            }}
          >
            <SystemIcon name="copy" className="size-4" />
          </Button></Tooltip>
        }
      />
      <p role="status" aria-live="polite" className="text-xs text-muted">
        {feedback}
      </p>
    </div>
  );
}
