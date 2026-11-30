"use client";

import * as React from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  FlexRender,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnFiltersState,
  type ColumnVisibilityState,
  type Row,
  type SortingState,
} from "@tanstack/react-table";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import { toast } from "sonner";
import { z } from "zod";

import { useIsMobile } from "@/hooks/use-mobile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  GripVerticalIcon,
  CircleCheckIcon,
  LoaderIcon,
  Columns3Icon,
  ChevronDownIcon,
  PlusIcon,
  ChevronsLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsRightIcon,
  TrendingUpIcon,
  CheckIcon,
  RobotArmIcon,
  Trash2Icon,
  ClockIcon,
} from "lucide-react";
import { getMenuNameById } from "@/lib/utils";

// New in v9: declare the features this table uses — anything you don't
// register is tree-shaken out of the bundle.
const features = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
});

const columnHelper = createColumnHelper<
  typeof features,
  z.infer<typeof schema>
>();

export const schema = z.object({
  id: z.number(),
  uuid: z.string(),
  menu_id: z.string(),
  description: z.string(),
  status: z.string(),
  customer_id: z.number(),
  customer_name: z.string(),
  created_at: z.string(),
});

// Format "2026-11-30 06:00:38" → "30 พ.ย. 14:32" style short time label.
function formatOrderTime(createdAt: string): string {
  if (!createdAt) return "";
  const match = createdAt.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!match) return createdAt;
  const [, , , , hour, minute] = match;
  return `${hour}:${minute}`;
}

export type count_data_schema = z.infer<typeof count_data_schema>;

export const count_data_schema = z.object({
  created: z.number(),
  waiting_payment: z.number(),
  pending: z.number(),
  paid: z.number(),
  active: z.number(),
  preparing: z.number(),
  cancelled: z.number(),
  completed: z.number(),
});

const STATUS_LABELS: Record<string, string> = {
  created: "สร้างแล้ว",
  waiting_payment: "รอจ่ายเงิน",
  pending: "รอรับออเดอร์",
  paid: "จ่ายเงินแล้ว",
  preparing: "กำลังทำ",
  completed: "เสร็จ",
  cancelled: "ยกเลิก",
};

// Create a separate component for the drag handle
function DragHandle({ id }: { id: number }) {
  const { attributes, listeners } = useSortable({
    id,
  });
  return (
    <Button
      {...attributes}
      {...listeners}
      variant="ghost"
      size="icon"
      className="size-7 text-muted-foreground hover:bg-transparent"
    >
      <GripVerticalIcon className="size-3 text-muted-foreground" />
      <span className="sr-only">Drag to reorder</span>
    </Button>
  );
}
type OrderRow = z.infer<typeof schema>;

// Every staff action is a single visible button so the dashboard works with one
// tap, without opening a menu.
function OrderActions({
  order,
  refresh,
}: {
  order: OrderRow;
  refresh?: () => void;
}) {
  const [busy, setBusy] = React.useState<string | null>(null);

  async function run(
    key: string,
    loadingMessage: string,
    successMessage: string,
    request: () => Promise<Response>,
  ) {
    if (busy) return;
    setBusy(key);
    toast.loading(loadingMessage, { id: "order-action" });
    try {
      const res = await request();
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(successMessage, { id: "order-action" });
        refresh?.();
      } else {
        toast.error(data.message || "ทำรายการไม่สำเร็จ", {
          id: "order-action",
        });
      }
    } catch {
      toast.error("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้", { id: "order-action" });
    } finally {
      setBusy(null);
    }
  }

  function sendToDobot() {
    return run(
      "dobot",
      "กำลังส่งออเดอร์เข้า DOBOT...",
      "ส่งออเดอร์เข้า DOBOT แล้ว",
      () =>
        fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ menus: [order] }),
        }),
    );
  }

  function confirmPayment() {
    return run(
      "pay",
      "กำลังยืนยันการจ่ายเงิน...",
      "ยืนยันการจ่ายเงินแล้ว",
      () =>
        fetch("/api/orders/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderUuid: order.uuid }),
        }),
    );
  }

  function cancelOrder() {
    return run(
      "cancel",
      "กำลังยกเลิกออเดอร์...",
      "ยกเลิกออเดอร์แล้ว",
      () =>
        fetch("/api/orders/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderUuid: order.uuid }),
        }),
    );
  }

  function completeOrder() {
    return run(
      "complete",
      "กำลังปิดออเดอร์...",
      "ออเดอร์เสร็จแล้ว",
      () =>
        fetch("/api/orders/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderUuid: order.uuid }),
        }),
    );
  }

  async function deleteOrder() {
    if (
      !confirm(
        `ต้องการลบออเดอร์ของ "${order.customer_name || "ลูกค้า"}" ใช่หรือไม่?`,
      )
    )
      return;
    await run("delete", "กำลังลบออเดอร์...", "ลบออเดอร์แล้ว", () =>
      fetch(`/api/orders?uuid=${encodeURIComponent(order.uuid)}`, {
        method: "DELETE",
      }),
    );
  }

  const disabled = busy !== null;

  return (
    <div className="flex items-center justify-end gap-1.5">
      {order.status === "waiting_payment" && (
        <Button size="sm" onClick={confirmPayment} disabled={disabled}>
          <CheckIcon className="size-4" />
          ยืนยันว่าจ่ายแล้ว
        </Button>
      )}

      {(order.status === "pending" || order.status === "paid") && (
        <Button size="sm" onClick={sendToDobot} disabled={disabled}>
          <RobotArmIcon className="size-4" />
          ส่งเข้า DOBOT
        </Button>
      )}

      {order.status === "preparing" && (
        <Button size="sm" onClick={completeOrder} disabled={disabled}>
          <CircleCheckIcon className="size-4" />
          เสร็จแล้ว
        </Button>
      )}

      {(order.status === "pending" || order.status === "waiting_payment") && (
        <Button
          size="sm"
          variant="outline"
          onClick={cancelOrder}
          disabled={disabled}
        >
          ยกเลิก
        </Button>
      )}

      <Button
        size="icon"
        variant="ghost"
        className="size-8 text-muted-foreground"
        onClick={deleteOrder}
        disabled={disabled}
        aria-label="ลบออเดอร์"
      >
        <Trash2Icon className="size-4" />
      </Button>
    </div>
  );
}

const columns = columnHelper.columns([
  columnHelper.display({
    id: "drag",
    header: () => null,
    cell: ({ row }) => <DragHandle id={row.original.id} />,
  }),
  columnHelper.display({
    id: "select",

    header: ({ table }) => (
      <div className="flex items-center justify-center">
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          indeterminate={
            table.getIsSomePageRowsSelected() &&
            !table.getIsAllPageRowsSelected()
          }
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Select all"
        />
      </div>
    ),

    cell: ({ row, table }) => {
      const selectedRows = table.getFilteredSelectedRowModel().rows;

      const selectedMenuId = selectedRows[0]?.original.menu_id;

      const isDisabled =
        !row.getCanSelect() ||
        (selectedMenuId !== undefined &&
          selectedMenuId !== row.original.menu_id);

      return (
        <div
          className={`flex items-center justify-center ${
            isDisabled ? "opacity-30 grayscale" : ""
          }`}
        >
          <Checkbox
            checked={row.getIsSelected()}
            disabled={isDisabled}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label="Select row"
            className={
              isDisabled
                ? "cursor-not-allowed border-muted-foreground/30"
                : "cursor-pointer"
            }
          />
        </div>
      );
    },

    enableSorting: false,
    enableHiding: false,
  }),
  columnHelper.accessor("menu_id", {
    header: "Menu Name",
    cell: ({ row }) => {
      return <TableCellViewer item={row.original} />;
    },
    enableHiding: false,
  }),
  columnHelper.accessor("customer_name", {
    header: "Customer Name",
    cell: ({ row }) => {
      return <p>{row.original.customer_name}</p>
    },
    enableHiding: false,
  }),
  columnHelper.accessor("created_at", {
    header: "เวลาที่สั่ง",
    cell: ({ row }) => (
      <p className="whitespace-nowrap text-muted-foreground">
        {formatOrderTime(row.original.created_at)}
      </p>
    ),
    enableSorting: true,
  }),
  columnHelper.accessor("description", {
    header: "Description",
    cell: ({ row }) => (
      <div className="w-72">
        <p className="whitespace-normal text-sm leading-relaxed text-foreground">
          {row.original.description}
        </p>
      </div>
    ),
  }),
  columnHelper.accessor("status", {
    header: "Status",
    cell: ({ row }) => {
      const status = row.original.status;
      const label = STATUS_LABELS[status] ?? status;
      return (
        <Badge variant="outline" className="px-1.5 text-muted-foreground">
          {status === "completed" ? (
            <CircleCheckIcon className="fill-green-500 dark:fill-green-400" />
          ) : status === "waiting_payment" || status === "pending" ? (
            <ClockIcon />
          ) : (
            <LoaderIcon />
          )}
          {label}
        </Badge>
      );
    },
  }),
  // columnHelper.display({
  //   id: "accept",
  //   cell: () => (
  //     <Button>Accept</Button>
  //   ),
  // }),
  // columnHelper.accessor("target", {
  //   header: () => <div className="w-full text-right">Target</div>,
  //   cell: ({ row }) => (
  //     <form
  //       onSubmit={(e) => {
  //         e.preventDefault()
  //         toast.promise(new Promise((resolve) => setTimeout(resolve, 1000)), {
  //           loading: `Saving ${row.original.description}`,
  //           success: "Done",
  //           error: "Error",
  //         })
  //       }}
  //     >
  //       <Label htmlFor={`${row.original.id}-target`} className="sr-only">
  //         Target
  //       </Label>
  //       <Input
  //         className="h-8 w-16 border-transparent bg-transparent text-right shadow-none hover:bg-input/30 focus-visible:border focus-visible:bg-background dark:bg-transparent dark:hover:bg-input/30 dark:focus-visible:bg-input/30"
  //         defaultValue={row.original.target}
  //         id={`${row.original.id}-target`}
  //       />
  //     </form>
  //   ),
  // }),
  // columnHelper.accessor("limit", {
  //   header: () => <div className="w-full text-right">Limit</div>,
  //   cell: ({ row }) => (
  //     <form
  //       onSubmit={(e) => {
  //         e.preventDefault()
  //         toast.promise(new Promise((resolve) => setTimeout(resolve, 1000)), {
  //           loading: `Saving ${row.original.description}`,
  //           success: "Done",
  //           error: "Error",
  //         })
  //       }}
  //     >
  //       <Label htmlFor={`${row.original.id}-limit`} className="sr-only">
  //         Limit
  //       </Label>
  //       <Input
  //         className="h-8 w-16 border-transparent bg-transparent text-right shadow-none hover:bg-input/30 focus-visible:border focus-visible:bg-background dark:bg-transparent dark:hover:bg-input/30 dark:focus-visible:bg-input/30"
  //         defaultValue={row.original.limit}
  //         id={`${row.original.id}-limit`}
  //       />
  //     </form>
  //   ),
  // }),
  // columnHelper.accessor("reviewer", {
  //   header: "Reviewer",
  //   cell: ({ row }) => {
  //     const isAssigned = row.original.reviewer !== "Assign reviewer"
  //     if (isAssigned) {
  //       return row.original.reviewer
  //     }
  //     return (
  //       <>
  //         <Label htmlFor={`${row.original.id}-reviewer`} className="sr-only">
  //           Reviewer
  //         </Label>
  //         <Select
  //           items={[
  //             { label: "Eddie Lake", value: "Eddie Lake" },
  //             { label: "Jamik Tashpulatov", value: "Jamik Tashpulatov" },
  //           ]}
  //         >
  //           <SelectTrigger
  //             className="w-38 **:data-[slot=select-value]:block **:data-[slot=select-value]:truncate"
  //             size="sm"
  //             id={`${row.original.id}-reviewer`}
  //           >
  //             <SelectValue placeholder="Assign reviewer" />
  //           </SelectTrigger>
  //           <SelectContent align="end">
  //             <SelectGroup>
  //               <SelectItem value="Eddie Lake">Eddie Lake</SelectItem>
  //               <SelectItem value="Jamik Tashpulatov">
  //                 Jamik Tashpulatov
  //               </SelectItem>
  //             </SelectGroup>
  //           </SelectContent>
  //         </Select>
  //       </>
  //     )
  //   },
  // }),
  columnHelper.display({
    id: "actions",
    header: () => <div className="w-full text-right">จัดการ</div>,
    cell: ({ row, table }) => (
      <OrderActions
        order={row.original}
        refresh={(table.options.meta as any)?.refreshData}
      />
    ),
  }),
]);
function DraggableRow({
  row,
}: {
  row: Row<typeof features, z.infer<typeof schema>>;
}) {
  const { transform, transition, setNodeRef, isDragging } = useSortable({
    id: row.original.id,
  });
  return (
    <TableRow
      data-state={row.getIsSelected() && "selected"}
      data-dragging={isDragging}
      ref={setNodeRef}
      className="relative z-0 data-[dragging=true]:z-10 data-[dragging=true]:opacity-80"
      style={{
        transform: CSS.Transform.toString(transform),
        transition: transition,
      }}
    >
      {row.getVisibleCells().map((cell) => (
        <TableCell key={cell.id}>
          <FlexRender cell={cell} />
        </TableCell>
      ))}
    </TableRow>
  );
}
export function DataTable({
  data: initialData,
  category,
}: {
  data: z.infer<typeof schema>[];
  category?: string;
}) {
  const [data, setData] = React.useState(() => initialData);
  React.useEffect(() => {
    setData(initialData);
  }, [initialData]);
  const [rowSelection, setRowSelection] = React.useState({});

  const [columnVisibility, setColumnVisibility] =
    React.useState<ColumnVisibilityState>({});
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    [],
  );
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [pagination, setPagination] = React.useState({
    pageIndex: 0,
    pageSize: 10,
  });
  const sortableId = React.useId();
  const sensors = useSensors(
    useSensor(MouseSensor, {}),
    useSensor(TouchSensor, {}),
    useSensor(KeyboardSensor, {}),
  );
  const dataIds = React.useMemo<UniqueIdentifier[]>(
    () => data?.map(({ id }) => id) || [],
    [data],
  );
  const table = useTable({
    features,
    data,
    columns,
    state: {
      sorting,
      columnVisibility,
      rowSelection,
      columnFilters,
      pagination,
    },
    getRowId: (row) => row.id.toString(),
    enableRowSelection: (row) =>
      row.original.status === "pending" || row.original.status === "paid",
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: setPagination,
  });
  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (active && over && active.id !== over.id) {
      setData((data) => {
        const oldIndex = dataIds.indexOf(active.id);
        const newIndex = dataIds.indexOf(over.id);
        return arrayMove(data, oldIndex, newIndex);
      });
    }
  }
  // Add these states
  const [view, setView] = React.useState("incoming");
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const sendingRef = React.useRef(false);

  const [count, setCount] = React.useState<count_data_schema>({
    created: 0,
    waiting_payment: 0,
    pending: 0,
    paid: 0,
    active: 0,
    preparing: 0,
    cancelled: 0,
    completed: 0,
  });

  const withCategory = (path: string) => {
    if (!category) return path;
    const separator = path.includes("?") ? "&" : "?";
    return `${path}${separator}category=${encodeURIComponent(category)}`;
  };

  async function fetchCount() {
    try {
      const res = await fetch(withCategory("/api/orders/count"), {
        cache: "no-store",
      });

      const data = await res.json();

      setCount(data);
    } catch (error) {
      console.error(error);
    }
  }

  React.useEffect(() => {
    fetchCount();

    // const interval = setInterval(fetchCount, 2000);

    // return () => clearInterval(interval);
  }, []);

  const fetchDataForView = async () => {
    setIsLoading(true);
    try {
      if (view === "outline") {
        const res = await fetch(withCategory(`/api/orders`));
        if (!res.ok) throw new Error("Failed to fetch");
        const result = await res.json();
        // Incoming view: show every order still waiting on the customer/staff
        const filtered = result.filter((item: any) =>
          ["waiting_payment", "pending", "paid"].includes(item.status),
        );
        const transformed = filtered.map((item: any) => ({
          ...item,
          menu_id: getMenuNameById(item.menu_id),
          description: item.description ?? "No description available",
        }));
        setData(transformed);
        return;
      }
      let viewQuery = view;
      if (view == "incoming") {
        viewQuery = "active";
      }
      const res = await fetch(withCategory(`/api/orders?status=${viewQuery}`));
      if (!res.ok) throw new Error("Failed to fetch");
      const result = await res.json();
      // Transform data if needed (like you did in parent)
      const transformed = result.map((item: any) => ({
        ...item,
        menu_id: getMenuNameById(item.menu_id),
        description: item.description ?? "No description available",
      }));
      console.log("Fetched data for view:", view, transformed);
      setData(transformed);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch data when view changes
  React.useEffect(() => {
    console.log("Fetching data for view:", view);

    fetchDataForView();

    // const interval = setInterval(fetchDataForView, 2000);

    // return () => clearInterval(interval);
  }, [view, category]); // Re-fetch when view or dashboard category changes

  // Live updates: the server pushes a "sync" event on every change, so status
  // and items update within milliseconds. Polling remains only as a fallback
  // in case the stream drops.
  React.useEffect(() => {
    if (typeof EventSource === "undefined") return;

    const source = new EventSource(withCategory("/api/orders/stream"));
    let debounce: number | null = null;
    const refresh = () => {
      if (debounce !== null) window.clearTimeout(debounce);
      debounce = window.setTimeout(() => {
        debounce = null;
        fetchDataForView();
        fetchCount();
      }, 50);
    };

    source.addEventListener("sync", refresh);
    // EventSource reconnects on its own after errors.

    return () => {
      if (debounce !== null) window.clearTimeout(debounce);
      source.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, category]);

  // Fallback auto-refresh if the live stream is unavailable
  React.useEffect(() => {
    const interval = setInterval(() => {
      fetchDataForView();
      fetchCount();
    }, 5000);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, category]);

  React.useEffect(() => {
    (table.options.meta as any) = {
      refreshData: () => {
        fetchDataForView();
        fetchCount();
      },
    };
  }, [table, fetchDataForView, fetchCount]);

  async function acceptOrder() {
    if (sendingRef.current) return;
    const selectedRows = table
      .getFilteredSelectedRowModel()
      .rows.map((row) => row.original);
    if (selectedRows.length === 0) return;

    sendingRef.current = true;
    setIsSending(true);
    toast.loading("Sending order(s) to DOBOT...", { id: "dobot-toast" });

    try {
      const res = await fetch(`/api/orders`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ menus: selectedRows, category }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || "Order(s) sent to DOBOT successfully", {
          id: "dobot-toast",
        });
        setRowSelection({});
        fetchDataForView();
        fetchCount();
      } else {
        toast.error(data.message || "Failed to send order to DOBOT", {
          id: "dobot-toast",
        });
      }
    } catch {
      toast.error("Network error while connecting to server", {
        id: "dobot-toast",
      });
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  }

  async function deleteSelectedOrders() {
    const selectedRows = table
      .getFilteredSelectedRowModel()
      .rows.map((row) => row.original);
    if (selectedRows.length === 0) return;

    if (
      !confirm(
        `Are you sure you want to delete ${selectedRows.length} selected order(s)?`,
      )
    )
      return;

    toast.loading("Deleting orders...", { id: "delete-toast" });
    try {
      const res = await fetch("/api/orders", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uuids: selectedRows.map((r) => r.uuid),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || "Orders deleted successfully", {
          id: "delete-toast",
        });
        setRowSelection({});
        fetchDataForView();
        fetchCount();
      } else {
        toast.error(data.message || "Failed to delete orders", {
          id: "delete-toast",
        });
      }
    } catch {
      toast.error("Network error while deleting orders", {
        id: "delete-toast",
      });
    }
  }

  return (
    <Tabs
      onValueChange={(value) => setView(value ?? "incoming")}
      value={view}
      defaultValue="incoming"
      className="w-full flex-col justify-start gap-6"
    >
      <div className="flex items-center justify-between px-4 lg:px-6">
        <Label htmlFor="view-selector" className="sr-only">
          View
        </Label>
        <Select
          value={view}
          onValueChange={(value) => setView(value ?? "incoming")}
          defaultValue="incoming"
        >
          <SelectTrigger
            className="flex w-fit @4xl/main:hidden"
            size="sm"
            id="view-selector"
          >
            <SelectValue placeholder="Select a view" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="incoming">ออเดอร์เข้า</SelectItem>
              <SelectItem value="cancelled">ยกเลิก</SelectItem>
              <SelectItem value="preparing">กำลังทำ</SelectItem>
              <SelectItem value="completed">เสร็จ</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <TabsList className="hidden **:data-[slot=badge]:size-5 **:data-[slot=badge]:rounded-full **:data-[slot=badge]:bg-muted-foreground/30 **:data-[slot=badge]:px-1 @4xl/main:flex">
          <TabsTrigger value="incoming">
            ออเดอร์เข้า{" "}
            {count !== null && count.active !== 0 ? (
              <Badge variant="secondary">{count.active}</Badge>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="cancelled">
            ยกเลิก{" "}
            {count !== null && count.cancelled !== 0 ? (
              <Badge variant="secondary">{count.cancelled}</Badge>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="preparing">
            กำลังทำ{" "}
            {count !== null && count.preparing !== 0 ? (
              <Badge variant="secondary">{count.preparing}</Badge>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="completed">
            เสร็จ{" "}
            {count !== null && count.completed !== 0 ? (
              <Badge variant="secondary">{count.completed}</Badge>
            ) : null}
          </TabsTrigger>
        </TabsList>
        <div className="flex items-center gap-2">
          {table.getFilteredSelectedRowModel().rows.length > 0 && (
            <Button
              size="sm"
              variant="destructive"
              onClick={deleteSelectedOrders}
            >
              <Trash2Icon className="size-4" />
              <span>
                Delete ({table.getFilteredSelectedRowModel().rows.length})
              </span>
            </Button>
          )}

          {view == "incoming" ? (
            <Button
              size="sm"
              onClick={acceptOrder}
              disabled={
                isSending || table.getFilteredSelectedRowModel().rows.length === 0
              }
            >
              {/* <CheckIcon /> */}
              <span className="hidden lg:inline">Send to DOBOT</span>
              <RobotArmIcon />
            </Button>
          ) : (
            <></>
          )}
        </div>
      </div>
      <TabsContent
        value="incoming"
        className="relative flex flex-col gap-4 overflow-auto px-4 lg:px-6"
      >
        <div className="overflow-hidden rounded-lg border">
          <DndContext
            collisionDetection={closestCenter}
            modifiers={[restrictToVerticalAxis]}
            onDragEnd={handleDragEnd}
            sensors={sensors}
            id={sortableId}
          >
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-muted">
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      return (
                        <TableHead key={header.id} colSpan={header.colSpan}>
                          {header.isPlaceholder ? null : (
                            <FlexRender header={header} />
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody className="**:data-[slot=table-cell]:first:w-8">
                {table.getRowModel().rows?.length ? (
                  <SortableContext
                    items={dataIds}
                    strategy={verticalListSortingStrategy}
                  >
                    {table.getRowModel().rows.map((row) => (
                      <DraggableRow key={row.id} row={row} />
                    ))}
                  </SortableContext>
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={columns.length}
                      className="h-24 text-center"
                    >
                      No results.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </DndContext>
        </div>
        <div className="flex items-center justify-between px-4">
          <div className="hidden flex-1 text-sm text-muted-foreground lg:flex">
            {table.getFilteredSelectedRowModel().rows.length} of{" "}
            {table.getFilteredRowModel().rows.length} row(s) selected.
          </div>
          <div className="flex w-full items-center gap-8 lg:w-fit">
            <div className="hidden items-center gap-2 lg:flex">
              <Label htmlFor="rows-per-page" className="text-sm font-medium">
                Rows per page
              </Label>
              <Select
                value={`${table.state.pagination.pageSize}`}
                onValueChange={(value) => {
                  table.setPageSize(Number(value));
                }}
                items={[10, 20, 30, 40, 50].map((pageSize) => ({
                  label: `${pageSize}`,
                  value: `${pageSize}`,
                }))}
              >
                <SelectTrigger size="sm" className="w-20" id="rows-per-page">
                  <SelectValue placeholder={table.state.pagination.pageSize} />
                </SelectTrigger>
                <SelectContent side="top">
                  <SelectGroup>
                    {[10, 20, 30, 40, 50].map((pageSize) => (
                      <SelectItem key={pageSize} value={`${pageSize}`}>
                        {pageSize}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex w-fit items-center justify-center text-sm font-medium">
              Page {table.state.pagination.pageIndex + 1} of{" "}
              {table.getPageCount()}
            </div>
            <div className="ml-auto flex items-center gap-2 lg:ml-0">
              <Button
                variant="outline"
                className="hidden h-8 w-8 p-0 lg:flex"
                onClick={() => table.setPageIndex(0)}
                disabled={!table.getCanPreviousPage()}
              >
                <span className="sr-only">Go to first page</span>
                <ChevronsLeftIcon />
              </Button>
              <Button
                variant="outline"
                className="size-8"
                size="icon"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                <span className="sr-only">Go to previous page</span>
                <ChevronLeftIcon />
              </Button>
              <Button
                variant="outline"
                className="size-8"
                size="icon"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                <span className="sr-only">Go to next page</span>
                <ChevronRightIcon />
              </Button>
              <Button
                variant="outline"
                className="hidden size-8 lg:flex"
                size="icon"
                onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                disabled={!table.getCanNextPage()}
              >
                <span className="sr-only">Go to last page</span>
                <ChevronsRightIcon />
              </Button>
            </div>
          </div>
        </div>
      </TabsContent>
      <TabsContent value="cancelled" className="relative flex flex-col gap-4 overflow-auto px-4 lg:px-6">
        <div className="overflow-hidden rounded-lg border">
          <DndContext
            collisionDetection={closestCenter}
            modifiers={[restrictToVerticalAxis]}
            onDragEnd={handleDragEnd}
            sensors={sensors}
            id={sortableId}
          >
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-muted">
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      return (
                        <TableHead key={header.id} colSpan={header.colSpan}>
                          {header.isPlaceholder ? null : (
                            <FlexRender header={header} />
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody className="**:data-[slot=table-cell]:first:w-8">
                {table.getRowModel().rows?.length ? (
                  <SortableContext
                    items={dataIds}
                    strategy={verticalListSortingStrategy}
                  >
                    {table.getRowModel().rows.map((row) => (
                      <DraggableRow key={row.id} row={row} />
                    ))}
                  </SortableContext>
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={columns.length}
                      className="h-24 text-center"
                    >
                      No results.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </DndContext>
        </div>
        <div className="flex items-center justify-between px-4">
          <div className="hidden flex-1 text-sm text-muted-foreground lg:flex">
            {table.getFilteredSelectedRowModel().rows.length} of{" "}
            {table.getFilteredRowModel().rows.length} row(s) selected.
          </div>
          <div className="flex w-full items-center gap-8 lg:w-fit">
            <div className="hidden items-center gap-2 lg:flex">
              <Label htmlFor="rows-per-page" className="text-sm font-medium">
                Rows per page
              </Label>
              <Select
                value={`${table.state.pagination.pageSize}`}
                onValueChange={(value) => {
                  table.setPageSize(Number(value));
                }}
                items={[10, 20, 30, 40, 50].map((pageSize) => ({
                  label: `${pageSize}`,
                  value: `${pageSize}`,
                }))}
              >
                <SelectTrigger size="sm" className="w-20" id="rows-per-page">
                  <SelectValue placeholder={table.state.pagination.pageSize} />
                </SelectTrigger>
                <SelectContent side="top">
                  <SelectGroup>
                    {[10, 20, 30, 40, 50].map((pageSize) => (
                      <SelectItem key={pageSize} value={`${pageSize}`}>
                        {pageSize}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex w-fit items-center justify-center text-sm font-medium">
              Page {table.state.pagination.pageIndex + 1} of{" "}
              {table.getPageCount()}
            </div>
            <div className="ml-auto flex items-center gap-2 lg:ml-0">
              <Button
                variant="outline"
                className="hidden h-8 w-8 p-0 lg:flex"
                onClick={() => table.setPageIndex(0)}
                disabled={!table.getCanPreviousPage()}
              >
                <span className="sr-only">Go to first page</span>
                <ChevronsLeftIcon />
              </Button>
              <Button
                variant="outline"
                className="size-8"
                size="icon"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                <span className="sr-only">Go to previous page</span>
                <ChevronLeftIcon />
              </Button>
              <Button
                variant="outline"
                className="size-8"
                size="icon"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                <span className="sr-only">Go to next page</span>
                <ChevronRightIcon />
              </Button>
              <Button
                variant="outline"
                className="hidden size-8 lg:flex"
                size="icon"
                onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                disabled={!table.getCanNextPage()}
              >
                <span className="sr-only">Go to last page</span>
                <ChevronsRightIcon />
              </Button>
            </div>
          </div>
        </div>
      </TabsContent>
      <TabsContent value={view === "completed" ? "completed" : "preparing"} className="relative flex flex-col gap-4 overflow-auto px-4 lg:px-6">
        <div className="overflow-hidden rounded-lg border">
          <DndContext
            collisionDetection={closestCenter}
            modifiers={[restrictToVerticalAxis]}
            onDragEnd={handleDragEnd}
            sensors={sensors}
            id={sortableId}
          >
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-muted">
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      return (
                        <TableHead key={header.id} colSpan={header.colSpan}>
                          {header.isPlaceholder ? null : (
                            <FlexRender header={header} />
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody className="**:data-[slot=table-cell]:first:w-8">
                {table.getRowModel().rows?.length ? (
                  <SortableContext
                    items={dataIds}
                    strategy={verticalListSortingStrategy}
                  >
                    {table.getRowModel().rows.map((row) => (
                      <DraggableRow key={row.id} row={row} />
                    ))}
                  </SortableContext>
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={columns.length}
                      className="h-24 text-center"
                    >
                      No results.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </DndContext>
        </div>
        <div className="flex items-center justify-between px-4">
          <div className="hidden flex-1 text-sm text-muted-foreground lg:flex">
            {table.getFilteredSelectedRowModel().rows.length} of{" "}
            {table.getFilteredRowModel().rows.length} row(s) selected.
          </div>
          <div className="flex w-full items-center gap-8 lg:w-fit">
            <div className="hidden items-center gap-2 lg:flex">
              <Label htmlFor="rows-per-page" className="text-sm font-medium">
                Rows per page
              </Label>
              <Select
                value={`${table.state.pagination.pageSize}`}
                onValueChange={(value) => {
                  table.setPageSize(Number(value));
                }}
                items={[10, 20, 30, 40, 50].map((pageSize) => ({
                  label: `${pageSize}`,
                  value: `${pageSize}`,
                }))}
              >
                <SelectTrigger size="sm" className="w-20" id="rows-per-page">
                  <SelectValue placeholder={table.state.pagination.pageSize} />
                </SelectTrigger>
                <SelectContent side="top">
                  <SelectGroup>
                    {[10, 20, 30, 40, 50].map((pageSize) => (
                      <SelectItem key={pageSize} value={`${pageSize}`}>
                        {pageSize}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex w-fit items-center justify-center text-sm font-medium">
              Page {table.state.pagination.pageIndex + 1} of{" "}
              {table.getPageCount()}
            </div>
            <div className="ml-auto flex items-center gap-2 lg:ml-0">
              <Button
                variant="outline"
                className="hidden h-8 w-8 p-0 lg:flex"
                onClick={() => table.setPageIndex(0)}
                disabled={!table.getCanPreviousPage()}
              >
                <span className="sr-only">Go to first page</span>
                <ChevronsLeftIcon />
              </Button>
              <Button
                variant="outline"
                className="size-8"
                size="icon"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                <span className="sr-only">Go to previous page</span>
                <ChevronLeftIcon />
              </Button>
              <Button
                variant="outline"
                className="size-8"
                size="icon"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                <span className="sr-only">Go to next page</span>
                <ChevronRightIcon />
              </Button>
              <Button
                variant="outline"
                className="hidden size-8 lg:flex"
                size="icon"
                onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                disabled={!table.getCanNextPage()}
              >
                <span className="sr-only">Go to last page</span>
                <ChevronsRightIcon />
              </Button>
            </div>
          </div>
        </div>
      </TabsContent>

    </Tabs>
  );
}
const chartData = [
  {
    month: "January",
    desktop: 186,
    mobile: 80,
  },
  {
    month: "February",
    desktop: 305,
    mobile: 200,
  },
  {
    month: "March",
    desktop: 237,
    mobile: 120,
  },
  {
    month: "April",
    desktop: 73,
    mobile: 190,
  },
  {
    month: "May",
    desktop: 209,
    mobile: 130,
  },
  {
    month: "June",
    desktop: 214,
    mobile: 140,
  },
];
const chartConfig = {
  desktop: {
    label: "Desktop",
    color: "var(--primary)",
  },
  mobile: {
    label: "Mobile",
    color: "var(--primary)",
  },
} satisfies ChartConfig;
function TableCellViewer({ item }: { item: z.infer<typeof schema> }) {
  const isMobile = useIsMobile();
  return (
    <Drawer swipeDirection={isMobile ? "down" : "right"}>
      <DrawerTrigger
        render={
          <Button
            variant="link"
            className="w-fit px-0 text-left text-foreground"
          />
        }
      >
        {item.menu_id}
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className="gap-1">
          <DrawerTitle>{item.menu_id}</DrawerTitle>
          <DrawerDescription>
            Showing total visitors for the last 6 months
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-4 overflow-y-auto px-4 text-sm">
          {!isMobile && (
            <>
              <ChartContainer config={chartConfig}>
                <AreaChart
                  accessibilityLayer
                  data={chartData}
                  margin={{
                    left: 0,
                    right: 10,
                  }}
                >
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    tickFormatter={(value) => value.slice(0, 3)}
                    hide
                  />
                  <ChartTooltip
                    cursor={false}
                    content={<ChartTooltipContent indicator="dot" />}
                  />
                  <Area
                    dataKey="mobile"
                    type="natural"
                    fill="var(--color-mobile)"
                    fillOpacity={0.6}
                    stroke="var(--color-mobile)"
                    stackId="a"
                  />
                  <Area
                    dataKey="desktop"
                    type="natural"
                    fill="var(--color-desktop)"
                    fillOpacity={0.4}
                    stroke="var(--color-desktop)"
                    stackId="a"
                  />
                </AreaChart>
              </ChartContainer>
              <Separator />
              <div className="grid gap-2">
                <div className="flex gap-2 leading-none font-medium">
                  Trending up by 5.2% this month{" "}
                  <TrendingUpIcon className="size-4" />
                </div>
                <div className="text-muted-foreground">
                  Showing total visitors for the last 6 months. This is just
                  some random text to test the layout. It spans multiple lines
                  and should wrap around.
                </div>
              </div>
              <Separator />
            </>
          )}
          <form className="flex flex-col gap-4">
            <div className="flex flex-col gap-3">
              <Label htmlFor="header">Header</Label>
              <Input id="header" defaultValue={item.menu_id} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-3">
                <Label htmlFor="type">Type</Label>
                <Select
                  defaultValue={item.status}
                  items={[
                    { label: "Table of Contents", value: "Table of Contents" },
                    { label: "Executive Summary", value: "Executive Summary" },
                    {
                      label: "Technical Approach",
                      value: "Technical Approach",
                    },
                    { label: "Design", value: "Design" },
                    { label: "Capabilities", value: "Capabilities" },
                    { label: "Focus Documents", value: "Focus Documents" },
                    { label: "Narrative", value: "Narrative" },
                    { label: "Cover Page", value: "Cover Page" },
                  ]}
                >
                  <SelectTrigger id="type" className="w-full">
                    <SelectValue placeholder="Select a type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="Table of Contents">
                        Table of Contents
                      </SelectItem>
                      <SelectItem value="Executive Summary">
                        Executive Summary
                      </SelectItem>
                      <SelectItem value="Technical Approach">
                        Technical Approach
                      </SelectItem>
                      <SelectItem value="Design">Design</SelectItem>
                      <SelectItem value="Capabilities">Capabilities</SelectItem>
                      <SelectItem value="Focus Documents">
                        Focus Documents
                      </SelectItem>
                      <SelectItem value="Narrative">Narrative</SelectItem>
                      <SelectItem value="Cover Page">Cover Page</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-3">
                <Label htmlFor="status">Status</Label>
                <Select
                  defaultValue={item.status}
                  items={[
                    { label: "Done", value: "Done" },
                    { label: "In Progress", value: "In Progress" },
                    { label: "Not Started", value: "Not Started" },
                  ]}
                >
                  <SelectTrigger id="status" className="w-full">
                    <SelectValue placeholder="Select a status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="Done">Done</SelectItem>
                      <SelectItem value="In Progress">In Progress</SelectItem>
                      <SelectItem value="Not Started">Not Started</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {/* <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-3">
                <Label htmlFor="target">Target</Label>
                <Input id="target" defaultValue={item.target} />
              </div>
              <div className="flex flex-col gap-3">
                <Label htmlFor="limit">Limit</Label>
                <Input id="limit" defaultValue={item.limit} />
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="reviewer">Reviewer</Label>
              <Select
                defaultValue={item.reviewer}
                items={[
                  { label: "Eddie Lake", value: "Eddie Lake" },
                  { label: "Jamik Tashpulatov", value: "Jamik Tashpulatov" },
                  { label: "Emily Whalen", value: "Emily Whalen" },
                ]}
              >
                <SelectTrigger id="reviewer" className="w-full">
                  <SelectValue placeholder="Select a reviewer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="Eddie Lake">Eddie Lake</SelectItem>
                    <SelectItem value="Jamik Tashpulatov">
                      Jamik Tashpulatov
                    </SelectItem>
                    <SelectItem value="Emily Whalen">Emily Whalen</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div> */}
          </form>
        </div>
        <DrawerFooter>
          <Button>Submit</Button>
          <DrawerClose render={<Button variant="outline" />}>Done</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
