export default function AppLink({ to, children, ...props }) {
  return <a href={`#${to}`} {...props}>{children}</a>
}
