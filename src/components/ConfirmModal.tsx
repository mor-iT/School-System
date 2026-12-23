/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { AlertTriangle, X, Info } from "lucide-react";

export interface ConfirmModalState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "info";
  onConfirm?: () => void;
}

interface ConfirmModalProps {
  state: ConfirmModalState;
  onClose: () => void;
}

export default function ConfirmModal({ state, onClose }: ConfirmModalProps) {
  if (!state.open) return null;

  const isInfoOnly = !state.onConfirm;
  const isDanger = state.variant === "danger";

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl text-right"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isDanger ? "bg-red-50 text-red-600" : "bg-blue-50 text-blue-600"
              }`}
            >
              {isDanger ? <AlertTriangle className="w-5 h-5" /> : <Info className="w-5 h-5" />}
            </div>
            <h3 className="text-sm font-black text-slate-900">{state.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed mb-6">{state.message}</p>

        <div className="flex items-center justify-end gap-2">
          {!isInfoOnly && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition"
            >
              {state.cancelLabel || "إلغاء"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (state.onConfirm) state.onConfirm();
              onClose();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition ${
              isDanger
                ? "bg-red-600 hover:bg-red-700"
                : "bg-blue-700 hover:bg-blue-800"
            }`}
          >
            {state.confirmLabel || (isInfoOnly ? "حسناً" : "تأكيد")}
          </button>
        </div>
      </div>
    </div>
  );
}
