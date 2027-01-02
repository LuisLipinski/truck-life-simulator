const PATHS = {
  overview: 'M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z',
  journal: 'M3 6h11v10H3V6Zm12 3h3.5L21 12v4h-6V9ZM7 19.5A2 2 0 1 0 7 15.5a2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  financial: 'M3 6h18v12H3V6Zm9 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM5 8v2a2 2 0 0 0 2-2H5Zm14 8v-2a2 2 0 0 0-2 2h2Z',
  rules: 'M5 3h11l3 3v15H5V3Zm3 6h8V7H8v2Zm0 4h8v-2H8v2Zm0 4h5v-2H8v2Z',
  mods: 'M20 11h-2V6h-5V4a2 2 0 1 0-4 0v2H4v5h2a2 2 0 1 1 0 4H4v6h6v-2a2 2 0 1 1 4 0v2h4v-5h2a2.5 2.5 0 0 0 0-5Z',
  edit: 'M4 17.2V20h2.8l8.3-8.3-2.8-2.8L4 17.2Zm13.3-7.7 1.4-1.4a1 1 0 0 0 0-1.4l-1.4-1.4a1 1 0 0 0-1.4 0l-1.4 1.4 2.8 2.8Z',
  trash: 'M9 3h6l1 2h4v2H4V5h4l1-2Zm-2 6h10l-.7 11H7.7L7 9Z',
  check: 'm9.5 16.2-4-4L4 13.7l5.5 5.5L20.5 8.2 19 6.7l-9.5 9.5Z',
  repeat: 'M7 7h9v3l4-4-4-4v3H5v6h2V7Zm10 10H8v-3l-4 4 4 4v-3h11v-6h-2v4Z',
  swap: 'm16 3 4 4-4 4V8H4V6h12V3ZM8 13v3h12v2H8v3l-4-4 4-4Z',
}

export default function Icon({ name, className = '' }) {
  return (
    <svg className={`icon ${className}`.trim()} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}
