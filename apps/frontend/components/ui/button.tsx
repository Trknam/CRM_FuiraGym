import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode; variant?: "primary" | "secondary" | "danger" | "ghost" };
export function Button({ children, variant = "primary", className = "", ...props }: Props) {
    const styles = { primary: "btn btn-primary", secondary: "btn btn-secondary", danger: "btn btn-danger", ghost: "btn" };
    return <button className={`${styles[variant]} ${className}`} {...props}>{children}</button>;
}