"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { PackagePlusIcon, Trash2Icon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Item } from "@/lib/dtos/item"
import type { GearType } from "@/lib/dtos/gear-type"
import { nameSaysGearType } from "@/lib/inventory/format"
import {
  setItemOwned,
  deleteItem,
  toggleDefaultPack,
  setItemGearType,
} from "@/lib/inventory/actions"
import { GearTypeSelect } from "@/components/inventory/gear-type-select"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { ListRow } from "@/components/common/list-row"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

interface ItemRowProps {
  item: Item
  gearTypes: GearType[]
}

export function ItemRow({ item, gearTypes }: ItemRowProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [gearTypeId, setGearTypeId] = useState(item.gearType?.id ?? "")
  const [choosingType, setChoosingType] = useState(false)

  const owned = item.status === "owned"
  // A type created from the picker reaches `gearTypes` only on the refresh that follows.
  const chosenType =
    gearTypes.find((gearType) => gearType.id === gearTypeId) ??
    (item.gearType?.id === gearTypeId ? item.gearType : null)
  // The type is shown only where it adds something: "Spare paddle" already says Paddle.
  const typeIsSaid = !!chosenType && nameSaysGearType(item.name, chosenType.name)

  // Shown at once; put back if the server refuses.
  function handleGearTypeChange(next: string) {
    const previous = gearTypeId
    setGearTypeId(next)
    setChoosingType(false)
    setError(null)
    startTransition(async () => {
      const result = await setItemGearType(item.id!, next || null)
      if (result.success) router.refresh()
      else {
        setGearTypeId(previous)
        setError(result.error)
      }
    })
  }

  // One control that both displays and sets owned state (M12 §F) — replaces the
  // old SUGGESTED/OWNED badge chip + separate "I own this" button pair.
  function handleOwnedChange(next: boolean) {
    setError(null)
    startTransition(async () => {
      const result = await setItemOwned(item.id!, next)
      if (result.success) router.refresh()
      else setError(result.error)
    })
  }

  function handleDelete() {
    setError(null)
    startTransition(async () => {
      const result = await deleteItem(item.id!)
      if (result.success) router.refresh()
      else setError(result.error)
    })
  }

  function handleToggleDefaultPack() {
    setError(null)
    startTransition(async () => {
      const result = await toggleDefaultPack(item.id!, !item.defaultPack)
      if (result.success) router.refresh()
      else setError(result.error)
    })
  }

  return (
    <ListRow className="flex flex-col gap-1 px-2 py-1.5">
      <div className="flex items-center justify-between gap-3">
        {/* Smaller at base so the name, its category and the row's controls fit a 320px
            row without wrapping; full size once there is width for it. */}
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className={cn("text-xs font-medium sm:text-sm", !owned && "text-muted-foreground")}>
            {item.name}
          </span>
          {!typeIsSaid && !choosingType && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => setChoosingType(true)}
              aria-label={
                gearTypeId ? `Change the type of ${item.name}` : `Set the type of ${item.name}`
              }
              className="text-muted-foreground hover:text-foreground text-[11px] underline-offset-2 hover:underline"
            >
              {gearTypeId ? (chosenType?.name ?? "Type") : "Set type"}
            </button>
          )}
        </span>
        <div className="flex items-center gap-2">
          <label className="text-muted-foreground flex cursor-pointer items-center gap-1.5 text-[11px]">
            Owned
            <Switch
              checked={owned}
              disabled={isPending}
              onCheckedChange={handleOwnedChange}
              aria-label={owned ? `Mark ${item.name} as not owned` : `Mark ${item.name} as owned`}
            />
          </label>
          <Button
            size="icon"
            variant={item.defaultPack ? "default" : "outline"}
            disabled={isPending}
            onClick={handleToggleDefaultPack}
            aria-pressed={!!item.defaultPack}
            aria-label={
              item.defaultPack
                ? `Remove ${item.name} from trip checklist`
                : `Add ${item.name} to trip checklist`
            }
            title={
              item.defaultPack
                ? "On trip checklist — click to remove from future trips"
                : "Add to trip checklist"
            }
            className="size-7"
          >
            <PackagePlusIcon className="size-3.5" />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                disabled={isPending}
                aria-label={`Delete ${item.name}`}
                className="text-muted-foreground hover:text-destructive size-7"
              >
                <Trash2Icon className="size-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {item.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will delete “{item.name}” from your gear. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDelete}
                  disabled={isPending}
                  className="bg-destructive hover:bg-destructive/90"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      {choosingType && (
        <div className="flex items-start gap-2">
          <GearTypeSelect
            aria-label={`Type of ${item.name}`}
            gearTypes={gearTypes}
            value={gearTypeId}
            onChange={handleGearTypeChange}
            disabled={isPending}
            className="min-w-0 flex-1 sm:max-w-[14rem] [&_select]:h-7 [&_select]:text-xs"
          />
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => setChoosingType(false)}
          >
            Cancel
          </Button>
        </div>
      )}
      {error && <p className="text-destructive text-xs">{error}</p>}
    </ListRow>
  )
}
