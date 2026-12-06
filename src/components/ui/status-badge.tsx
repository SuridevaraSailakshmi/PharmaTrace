import * as React from "react"
import { Badge } from "./badge"
import { CheckCircle2, XCircle, AlertCircle, Archive, ShieldCheck } from "lucide-react"

export type StatusType = 
  | "GENERATED" 
  | "VOID" 
  | "CANCELLED" 
  | "ARCHIVED" 
  | "ACTIVE" 
  | "INACTIVE";

interface StatusBadgeProps {
  status: StatusType | string;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const normalizedStatus = (status || '').toUpperCase() as StatusType;

  const config: Record<string, { variant: "success" | "destructive" | "warning" | "info" | "secondary" | "gold", icon: React.ElementType }> = {
    GENERATED: { variant: "success", icon: CheckCircle2 },
    ACTIVE: { variant: "success", icon: ShieldCheck },
    VOID: { variant: "destructive", icon: XCircle },
    CANCELLED: { variant: "destructive", icon: XCircle },
    INACTIVE: { variant: "destructive", icon: XCircle },
    ARCHIVED: { variant: "secondary", icon: Archive },
  };

  const current = config[normalizedStatus] || { variant: "gold", icon: AlertCircle };
  const Icon = current.icon;

  return (
    <Badge variant={current.variant} className={className}>
      <Icon className="mr-1 h-3 w-3" />
      {normalizedStatus}
    </Badge>
  );
}
