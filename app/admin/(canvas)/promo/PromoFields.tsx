"use client";

import { useState, type ComponentProps } from "react";
import { formatWon, parseWon } from "@/lib/promo";

/** A text field that keeps its last value when it is left empty. */
export function TextField({ value, onText, onDone, allowEmpty = false, ...props }: Omit<ComponentProps<"input">, "value" | "onChange" | "onBlur"> & {
  value: string;
  onText: (text: string) => void;
  onDone: () => void;
  allowEmpty?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input {...props} value={draft ?? value}
    onChange={(event) => {
      setDraft(event.target.value);
      const text = event.target.value.trim();
      if (text || allowEmpty) onText(text);
    }}
    onBlur={() => { setDraft(null); onDone(); }} />;
}

/** Digits only, with commas. `onPrice` gets 0 when the field is emptied. */
export function MoneyField({ value, onPrice, onDone, ...props }: Omit<ComponentProps<"input">, "value" | "onChange" | "onBlur"> & {
  value: number | null;
  onPrice: (price: number) => void;
  onDone: () => void;
}) {
  const [empty, setEmpty] = useState(false);
  return <input {...props} inputMode="numeric" autoComplete="off" value={empty || !value ? "" : formatWon(value)}
    onChange={(event) => {
      const input = event.target, price = parseWon(input.value);
      // The caret stays as many digits from the end as it was.
      const after = input.value.slice(input.selectionStart ?? input.value.length).replace(/\D/g, "").length;
      setEmpty(!price);
      onPrice(price);
      requestAnimationFrame(() => {
        if (input.ownerDocument.activeElement !== input) return;
        let caret = input.value.length;
        for (let digits = after; caret > 0 && digits > 0;) if (/\d/.test(input.value[--caret])) digits--;
        // In front of a comma, so that Backspace takes a digit and not the comma.
        if (input.value[caret - 1] === ",") caret--;
        input.setSelectionRange(caret, caret);
      });
    }}
    onBlur={() => { setEmpty(false); onDone(); }} />;
}
