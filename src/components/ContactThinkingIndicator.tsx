/** The site's connection icon, gently pulsing while an agent reply is pending. */
export function ContactThinkingIndicator({ label }: { label: string }) {
  return (
    <div className="chat-thinking" role="status">
      <svg viewBox="0 0 128 128" aria-hidden="true" focusable="false">
        <g className="chat-thinking-links">
          <g
            transform="translate(14 14)"
            fill="none"
            strokeWidth="14"
            strokeLinecap="round"
          >
            <path d="M49 30H34C8 30 8 70 34 70H49" stroke="#007f73" />
            <path d="M51 30H66C92 30 92 70 66 70H51" stroke="#007f73" />
            <path
              className="chat-thinking-connection"
              d="M37 50H63"
              stroke="#f4c542"
            />
          </g>
        </g>
      </svg>
      <span>{label}</span>
    </div>
  );
}
