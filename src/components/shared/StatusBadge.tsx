import { Badge } from "@/components/ui/badge";
import { codingResultLabel, orderStatusLabel, priorityLabel, taskStatusLabel, vehicleStatusLabel } from "@/lib/labels";
import type { CodingResult, OrderStatus, Priority, TaskStatus, VehicleStatus } from "@/lib/types";

type V = "success" | "warning" | "info" | "danger" | "muted" | "secondary";
const taskV: Record<TaskStatus, V> = { zu_pruefen: "info", nicht_erforderlich: "muted", offen: "secondary", in_arbeit: "warning", wartet: "danger", erledigt: "success" };
const prioV: Record<Priority, V> = { niedrig: "muted", mittel: "secondary", hoch: "warning", kritisch: "danger" };
const vehV: Record<VehicleStatus, V> = { eingang: "info", in_arbeit: "warning", wartet: "danger", abgeschlossen: "success" };
const codV: Record<CodingResult, V> = { geplant: "info", erfolgreich: "success", fehlgeschlagen: "danger", zurueckgesetzt: "muted" };
const ordV: Record<OrderStatus, V> = { angefragt: "info", bestellt: "warning", geliefert: "success", verbaut: "secondary", storniert: "muted" };

export const TaskStatusBadge = ({ s }: { s: TaskStatus }) => <Badge variant={taskV[s]}>{taskStatusLabel[s]}</Badge>;
export const PriorityBadge = ({ s }: { s: Priority }) => <Badge variant={prioV[s]}>{priorityLabel[s]}</Badge>;
export const VehicleStatusBadge = ({ s }: { s: VehicleStatus }) => <Badge variant={vehV[s]}>{vehicleStatusLabel[s]}</Badge>;
export const CodingBadge = ({ s }: { s: CodingResult }) => <Badge variant={codV[s]}>{codingResultLabel[s]}</Badge>;
export const OrderBadge = ({ s }: { s: OrderStatus }) => <Badge variant={ordV[s]}>{orderStatusLabel[s]}</Badge>;
