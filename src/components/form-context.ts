"use client";
import { createContext } from "react";

/** Messages found by our own checks before a form is sent, keyed by the field's id. */
export const FormErrors = createContext<{ errors: Record<string, string>; clear: (id: string) => void }>({ errors: {}, clear: () => {} });
