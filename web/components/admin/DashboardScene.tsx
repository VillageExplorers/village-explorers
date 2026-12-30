/* The dashboard's one illustration: a still woodland morning behind the
   greeting. Decorative and never animated, so the page stays quick to read. */
export function DashboardScene() {
  return (
    <svg className="ve-welcome-art" viewBox="0 0 640 170" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" focusable="false">
      <circle cx="468" cy="62" r="30" fill="#eac66b" />
      <circle cx="468" cy="62" r="46" fill="#eac66b" opacity="0.18" />
      <path d="M150 170 C240 104 330 96 420 122 C500 144 570 108 640 84 V170Z" fill="#4f6b42" />
      <path d="M250 170 C330 126 420 128 490 146 C550 160 600 142 640 126 V170Z" fill="#91ad80" />
      <g>
        <path d="M556 134v-34" stroke="#6c4c2e" strokeWidth="5" strokeLinecap="round" />
        <circle cx="544" cy="92" r="15" fill="#6d8a5c" />
        <circle cx="567" cy="90" r="16" fill="#b9cdaa" />
        <circle cx="555" cy="76" r="17" fill="#a3bd93" />
        <path d="M601 132v-22" stroke="#6c4c2e" strokeWidth="4" strokeLinecap="round" />
        <circle cx="594" cy="103" r="10" fill="#6d8a5c" />
        <circle cx="607" cy="99" r="12" fill="#a3bd93" />
      </g>
      <g>
        <path d="M424 128h34v22h-34z" fill="#f7f3e8" />
        <path d="M424 128h11v22h-11z" fill="#e3dccb" />
        <path d="M418 130 L441 110 L464 130 L460 133 L441 117 L422 133Z" fill="#d58b70" />
        <path d="M437 150v-10a4 4 0 0 1 8 0v10z" fill="#8f6a44" />
        <rect x="449" y="134" width="6" height="6" rx="1" fill="#eac66b" />
      </g>
      <path d="M441 151 C444 160 420 160 410 170" stroke="#f6e6bc" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 11" fill="none" />
      <path d="M640 156 C590 146 540 158 500 170 H640Z" fill="#4f6b42" />
    </svg>
  );
}
