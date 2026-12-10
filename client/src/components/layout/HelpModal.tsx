import { X, Keyboard, HelpCircle } from 'lucide-react';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
    >
      <div
        className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-lg w-full p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-blue-600" />
            <h2 id="help-modal-title" className="text-lg font-semibold text-gray-900">
              JUSU Portal Help &amp; Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
            aria-label="Close help modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-5 text-sm text-gray-700">
          <div>
            <h3 className="font-semibold text-gray-900 mb-1.5">Quick Guide</h3>
            <ul className="list-disc pl-5 space-y-1 text-gray-600">
              <li>Browse all 20 official Jimma University clubs under JUSU from the home directory.</li>
              <li>Students can join up to <strong>5 active clubs</strong> simultaneously.</li>
              <li>Events and budgets require Faculty Advisor (and Student Union for major items) approval.</li>
              <li>Active club members can vote in club elections (one vote per position).</li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-1.5">
              <Keyboard className="h-4 w-4 text-gray-500" />
              Keyboard Shortcuts
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                <span>Focus Global Search</span>
                <kbd className="px-1.5 py-0.5 bg-white border border-gray-300 rounded font-mono">
                  Ctrl + F
                </kbd>
              </div>
              <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                <span>Save Active Form</span>
                <kbd className="px-1.5 py-0.5 bg-white border border-gray-300 rounded font-mono">
                  Ctrl + S
                </kbd>
              </div>
              <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                <span>Toggle Notifications</span>
                <kbd className="px-1.5 py-0.5 bg-white border border-gray-300 rounded font-mono">
                  Alt + N
                </kbd>
              </div>
              <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                <span>Close Modals / Drawers</span>
                <kbd className="px-1.5 py-0.5 bg-white border border-gray-300 rounded font-mono">
                  Esc
                </kbd>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
