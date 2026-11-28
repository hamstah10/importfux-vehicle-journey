import { Badge } from "@/components/ui/badge";
import { STATUS_LABEL, type RequestStatus } from "@/services/intake";

const V: Record<RequestStatus, "default" | "secondary" | "outline" | "destructive"> = { entwurf: "outline", versendet: "secondary", teilweise: "secondary", abgeschlossen: "default", abgelaufen: "destructive", widerrufen: "destructive" };
export const RequestStatusBadge = ({ s }: { s: RequestStatus }) => <Badge variant={V[s]}>{STATUS_LABEL[s]}</Badge>;
