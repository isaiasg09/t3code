import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveBulkThreadActions } from "@t3tools/client-runtime/state/thread-selection";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ThreadGroup } from "@t3tools/contracts/orchestrationV2";
import type { TimestampFormat } from "@t3tools/contracts/settings";
import { part, plural, useGT, useMessages } from "gt-react";
import {
  ArchiveIcon,
  CheckIcon,
  ClockIcon,
  EllipsisIcon,
  Trash2Icon,
  Undo2Icon,
  XIcon,
} from "lucide-react";
import { useEffect } from "react";

import { readEnvironmentScope } from "../../state/session";
import { threadTriagePermitted } from "../../state/use-orchestration-command";
import { useThreadSelectionStore } from "../../threadSelectionStore";
import { requestCustomSnooze, type SnoozeChoice } from "../customSnoozeDialogStore";
import { pickSnoozePreset, resolveSnoozePresets } from "../Sidebar.snooze";
import { joinableGroups } from "../ThreadGroupDialog";
import { Button } from "../ui/button";
import {
  Menu,
  MenuItem,
  MenuItemDetail,
  MenuPopup,
  MenuSeparator,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export interface BulkThreadSelectionHandlers {
  readonly settle: (threads: ReadonlyArray<EnvironmentThreadShell>) => void;
  readonly unsettle: (threads: ReadonlyArray<EnvironmentThreadShell>) => void;
  readonly snooze: (threads: ReadonlyArray<EnvironmentThreadShell>, preset: SnoozeChoice) => void;
  readonly unsnooze: (threads: ReadonlyArray<EnvironmentThreadShell>) => void;
  readonly pin: (threads: ReadonlyArray<EnvironmentThreadShell>) => void;
  readonly unpin: (threads: ReadonlyArray<EnvironmentThreadShell>) => void;
  readonly regenerateTitles: (threads: ReadonlyArray<EnvironmentThreadShell>) => void;
  readonly markUnread: (threads: ReadonlyArray<EnvironmentThreadShell>) => void;
  readonly group: (threads: ReadonlyArray<EnvironmentThreadShell>, group?: ThreadGroup) => void;
  readonly ungroup: (threads: ReadonlyArray<EnvironmentThreadShell>) => void;
  readonly archive: (threads: ReadonlyArray<EnvironmentThreadShell>) => void;
  readonly deleteThreads: (threads: ReadonlyArray<EnvironmentThreadShell>) => void;
}

export interface SidebarThreadSelectionBarProps {
  readonly orderedThreadKeys: readonly string[];
  readonly threadByKey: ReadonlyMap<string, EnvironmentThreadShell>;
  readonly serverConfigs: ReadonlySet<EnvironmentId>;
  readonly snoozeNow: string;
  readonly timestampFormat: TimestampFormat;
  readonly actions: BulkThreadSelectionHandlers;
}

/**
 * Isolated floating/docked bulk action bar for sidebar multi-select. Subscribes
 * to the selection store internally so toggling rows never re-renders Sidebar.
 */
export function SidebarThreadSelectionBar(props: SidebarThreadSelectionBarProps) {
  const gt = useGT();
  const messages = useMessages();
  const selectionMode = useThreadSelectionStore((state) => state.selectionMode);
  const deleting = useThreadSelectionStore((state) => state.deleting);
  const selectedThreadKeys = useThreadSelectionStore((state) => state.selectedThreadKeys);
  const toggleSelectAll = useThreadSelectionStore((state) => state.toggleSelectAll);
  const clearSelection = useThreadSelectionStore((state) => state.clearSelection);
  const pruneSelection = useThreadSelectionStore((state) => state.pruneSelection);

  const active = selectionMode || selectedThreadKeys.size > 0;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- prunes selected thread keys when rows leave the visible sidebar list
  useEffect(() => {
    if (!active || deleting || selectedThreadKeys.size === 0) return;
    const visibleKeySet = new Set(props.orderedThreadKeys);
    let hasStale = false;
    for (const key of selectedThreadKeys) {
      if (!visibleKeySet.has(key)) {
        hasStale = true;
        break;
      }
    }
    if (hasStale) pruneSelection(visibleKeySet);
  }, [active, deleting, props.orderedThreadKeys, pruneSelection, selectedThreadKeys]);

  if (!active) return null;

  const selectedThreads: EnvironmentThreadShell[] = [];
  for (const key of props.orderedThreadKeys) {
    if (!selectedThreadKeys.has(key)) continue;
    const thread = props.threadByKey.get(key);
    if (thread) selectedThreads.push(thread);
  }
  const selectedCount = selectedThreads.length;
  const visibleCount = props.orderedThreadKeys.length;
  const allVisibleSelected =
    visibleCount > 0 && props.orderedThreadKeys.every((key) => selectedThreadKeys.has(key));

  const plan = resolveBulkThreadActions({
    threads: selectedThreads,
    now: props.snoozeNow,
    settlementEnvironmentIds: props.serverConfigs,
    snoozeEnvironmentIds: props.serverConfigs,
    pinningEnvironmentIds: props.serverConfigs,
    titleRegenerationEnvironmentIds: props.serverConfigs,
    canOperateEnvironment: (envId) => readEnvironmentScope(envId, AuthOrchestrationOperateScope),
    isTriageAllowed: (envId) => threadTriagePermitted(envId),
  });

  const isSubset = (targetCount: number) =>
    selectedCount > 0 && targetCount > 0 && targetCount < selectedCount;

  const settleLabel = isSubset(plan.settle.length)
    ? gt`Settle (${{ count: plan.settle.length }})`
    : gt({ context: "verb, thread action" })`Settle`;
  const unsettleLabel = isSubset(plan.unsettle.length)
    ? gt`Un-settle (${{ count: plan.unsettle.length }})`
    : gt({ context: "verb, thread action" })`Un-settle`;
  const snoozeLabel = isSubset(plan.snooze.length)
    ? gt`Snooze (${{ count: plan.snooze.length }})`
    : gt({ context: "verb, thread action" })`Snooze`;
  const wakeLabel = isSubset(plan.unsnooze.length)
    ? gt`Wake (${{ count: plan.unsnooze.length }})`
    : gt({ context: "verb, thread action" })`Wake`;
  const pinLabel = isSubset(plan.pin.length)
    ? gt`Pin (${{ count: plan.pin.length }})`
    : gt({ context: "verb, thread action" })`Pin`;
  const unpinLabel = isSubset(plan.unpin.length)
    ? gt`Unpin (${{ count: plan.unpin.length }})`
    : gt({ context: "verb, thread action" })`Unpin`;
  const regenerateTitlesLabel = isSubset(plan.regenerateTitle.length)
    ? gt`Regenerate titles (${{ count: plan.regenerateTitle.length }})`
    : gt`Regenerate titles`;
  const markUnreadLabel = isSubset(plan.markUnread.length)
    ? gt`Mark unread (${{ count: plan.markUnread.length }})`
    : gt`Mark unread`;
  const archiveLabel = isSubset(plan.archive.length)
    ? gt`Archive (${{ count: plan.archive.length }})`
    : gt({ context: "verb, thread action" })`Archive`;
  const deleteLabel = isSubset(plan.delete.length)
    ? gt`Delete (${{ count: plan.delete.length }})`
    : gt({ context: "verb, thread action" })`Delete`;

  const snoozeEnvironmentId = plan.snooze[0]?.environmentId;
  const snoozePresets =
    snoozeEnvironmentId === undefined
      ? []
      : resolveSnoozePresets(
          new Date(props.snoozeNow),
          props.timestampFormat,
          snoozeEnvironmentId,
          messages,
        );

  const handlePickSnooze = (presetId: string) => {
    if (deleting || snoozeEnvironmentId === undefined || plan.snooze.length === 0) return;
    const picked = pickSnoozePreset(
      snoozePresets,
      presetId,
      props.timestampFormat,
      snoozeEnvironmentId,
      messages,
    );
    if (picked) props.actions.snooze(plan.snooze, picked);
  };

  const handleCustomSnooze = () => {
    if (deleting || plan.snooze.length === 0) return;
    const targets = plan.snooze;
    void requestCustomSnooze().then((choice) => {
      if (choice) props.actions.snooze(targets, choice);
    });
  };

  const primaryAction =
    plan.primaryAction === "unsettle"
      ? {
          label: unsettleLabel,
          icon: <Undo2Icon aria-hidden />,
          disabled: deleting || plan.unsettle.length === 0,
          onClick: () => props.actions.unsettle(plan.unsettle),
        }
      : plan.primaryAction === "archive"
        ? {
            label: archiveLabel,
            icon: <ArchiveIcon aria-hidden />,
            disabled: deleting || plan.archive.length === 0,
            onClick: () => props.actions.archive(plan.archive),
          }
        : {
            label: settleLabel,
            icon: <CheckIcon aria-hidden />,
            disabled: deleting || plan.settle.length === 0,
            onClick: () => props.actions.settle(plan.settle),
          };

  const secondaryIsWake = plan.secondaryAction === "unsnooze";
  const snoozeDisabled = deleting || plan.snooze.length === 0;
  const groups = selectedThreads.length > 0 ? joinableGroups(selectedThreads) : null;
  const canGroupOperate =
    selectedThreads.length > 0 &&
    selectedThreads.every((thread) =>
      readEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope),
    );
  const showGroupMenu = groups !== null;
  const hasGroupedSelection = selectedThreads.some((thread) => thread.group != null);

  const hasStatusMore =
    (plan.primaryAction !== "unsettle" && plan.unsettle.length > 0) ||
    (!secondaryIsWake && plan.unsnooze.length > 0) ||
    (secondaryIsWake && plan.snooze.length > 0) ||
    plan.pin.length > 0 ||
    plan.unpin.length > 0 ||
    plan.markUnread.length > 0;
  const hasOrganizeMore = plan.regenerateTitle.length > 0 || showGroupMenu;
  const hasRemoveMore =
    (plan.primaryAction !== "archive" && plan.archive.length > 0) || plan.delete.length > 0;
  const hasMoreActions = hasStatusMore || hasOrganizeMore || hasRemoveMore;

  const countLabel =
    selectedCount === 0
      ? gt`Select threads`
      : gt`${plural(
          { count: selectedCount },
          {
            one: part`${{ count: selectedCount }} selected`,
            other: part`${{ count: selectedCount }} selected`,
          },
        )}`;

  const selectAllLabel = allVisibleSelected ? gt`Deselect all` : gt`Select all`;

  return (
    <div
      data-testid="sidebar-thread-selection-bar"
      className="flex shrink-0 flex-col gap-1.5 border-t border-sidebar-border bg-sidebar px-2.5 py-2"
    >
      <div className="flex min-w-0 items-center gap-1">
        <span
          aria-live="polite"
          className="min-w-0 flex-1 truncate text-xs font-medium text-sidebar-foreground"
        >
          {countLabel}
        </span>
        <Button
          size="xs"
          variant="ghost-muted"
          disabled={deleting || visibleCount === 0}
          onClick={() => toggleSelectAll(props.orderedThreadKeys)}
        >
          {selectAllLabel}
        </Button>
        <SharedTooltipTrigger
          label={gt`Cancel selection`}
          render={
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Cancel selection`}
              disabled={deleting}
              onClick={clearSelection}
            />
          }
        >
          <XIcon aria-hidden />
        </SharedTooltipTrigger>
      </div>
      <div className="flex min-w-0 items-center gap-1.5">
        <Button
          size="xs"
          variant="outline"
          className="min-w-0 flex-1"
          disabled={primaryAction.disabled}
          onClick={primaryAction.onClick}
        >
          {primaryAction.icon}
          <span className="truncate">{primaryAction.label}</span>
        </Button>

        {secondaryIsWake ? (
          <SharedTooltipTrigger
            label={wakeLabel}
            render={
              <Button
                size="icon-xs"
                variant="outline"
                aria-label={wakeLabel}
                disabled={deleting || plan.unsnooze.length === 0}
                onClick={() => props.actions.unsnooze(plan.unsnooze)}
              />
            }
          >
            <ClockIcon aria-hidden />
          </SharedTooltipTrigger>
        ) : (
          <Menu>
            <SharedTooltipTrigger
              label={snoozeLabel}
              render={
                <MenuTrigger
                  render={
                    <Button
                      size="icon-xs"
                      variant="outline"
                      aria-label={snoozeLabel}
                      disabled={snoozeDisabled}
                    />
                  }
                />
              }
            >
              <ClockIcon aria-hidden />
            </SharedTooltipTrigger>
            <MenuPopup side="top" align="start">
              {snoozePresets.map((preset) => (
                <MenuItem key={preset.id} onClick={() => handlePickSnooze(preset.id)}>
                  <span>{preset.label}</span>
                  <MenuItemDetail>{preset.whenLabel}</MenuItemDetail>
                </MenuItem>
              ))}
              {snoozePresets.length > 0 ? <MenuSeparator /> : null}
              <MenuItem onClick={handleCustomSnooze}>
                {gt({ context: "custom snooze time" })`Custom…`}
              </MenuItem>
            </MenuPopup>
          </Menu>
        )}

        <Button
          size="xs"
          variant="destructive-outline"
          className="min-w-0 flex-1"
          disabled={deleting || plan.delete.length === 0}
          onClick={() => props.actions.deleteThreads(plan.delete)}
        >
          <Trash2Icon aria-hidden />
          <span className="truncate">{deleteLabel}</span>
        </Button>

        <Menu>
          <SharedTooltipTrigger
            label={gt`More actions`}
            render={
              <MenuTrigger
                render={
                  <Button
                    size="icon-xs"
                    variant="outline"
                    aria-label={gt`More actions`}
                    disabled={deleting || !hasMoreActions}
                  />
                }
              />
            }
          >
            <EllipsisIcon aria-hidden />
          </SharedTooltipTrigger>
          <MenuPopup side="top" align="end">
            {plan.primaryAction !== "unsettle" && plan.unsettle.length > 0 ? (
              <MenuItem onClick={() => props.actions.unsettle(plan.unsettle)}>
                {unsettleLabel}
              </MenuItem>
            ) : null}
            {!secondaryIsWake && plan.unsnooze.length > 0 ? (
              <MenuItem onClick={() => props.actions.unsnooze(plan.unsnooze)}>{wakeLabel}</MenuItem>
            ) : null}
            {secondaryIsWake && plan.snooze.length > 0 ? (
              <MenuSub>
                <MenuSubTrigger>{snoozeLabel}</MenuSubTrigger>
                <MenuSubPopup>
                  {snoozePresets.map((preset) => (
                    <MenuItem key={preset.id} onClick={() => handlePickSnooze(preset.id)}>
                      <span>{preset.label}</span>
                      <MenuItemDetail>{preset.whenLabel}</MenuItemDetail>
                    </MenuItem>
                  ))}
                  {snoozePresets.length > 0 ? <MenuSeparator /> : null}
                  <MenuItem onClick={handleCustomSnooze}>
                    {gt({ context: "custom snooze time" })`Custom…`}
                  </MenuItem>
                </MenuSubPopup>
              </MenuSub>
            ) : null}
            {plan.pin.length > 0 ? (
              <MenuItem onClick={() => props.actions.pin(plan.pin)}>{pinLabel}</MenuItem>
            ) : null}
            {plan.unpin.length > 0 ? (
              <MenuItem onClick={() => props.actions.unpin(plan.unpin)}>{unpinLabel}</MenuItem>
            ) : null}
            {plan.markUnread.length > 0 ? (
              <MenuItem onClick={() => props.actions.markUnread(plan.markUnread)}>
                {markUnreadLabel}
              </MenuItem>
            ) : null}

            {hasStatusMore && hasOrganizeMore ? <MenuSeparator /> : null}

            {plan.regenerateTitle.length > 0 ? (
              <MenuItem onClick={() => props.actions.regenerateTitles(plan.regenerateTitle)}>
                {regenerateTitlesLabel}
              </MenuItem>
            ) : null}
            {showGroupMenu ? (
              groups.length === 0 ? (
                <MenuItem
                  disabled={!canGroupOperate}
                  onClick={() => props.actions.group(selectedThreads)}
                >
                  {hasGroupedSelection ? gt`Move to group…` : gt`Add to group…`}
                </MenuItem>
              ) : (
                <MenuSub>
                  <MenuSubTrigger disabled={!canGroupOperate}>
                    {hasGroupedSelection ? gt`Move to group` : gt`Add to group`}
                  </MenuSubTrigger>
                  <MenuSubPopup>
                    {groups.map((group) => (
                      <MenuItem
                        key={group.id}
                        disabled={!canGroupOperate}
                        onClick={() => props.actions.group(selectedThreads, group)}
                      >
                        {group.name}
                      </MenuItem>
                    ))}
                    <MenuSeparator />
                    <MenuItem
                      disabled={!canGroupOperate}
                      onClick={() => props.actions.group(selectedThreads)}
                    >
                      {gt`New group…`}
                    </MenuItem>
                  </MenuSubPopup>
                </MenuSub>
              )
            ) : null}
            {showGroupMenu && hasGroupedSelection ? (
              <MenuItem
                disabled={!canGroupOperate}
                onClick={() => props.actions.ungroup(selectedThreads)}
              >
                {gt`Remove from group`}
              </MenuItem>
            ) : null}

            {(hasStatusMore || hasOrganizeMore) && hasRemoveMore ? <MenuSeparator /> : null}

            {plan.primaryAction !== "archive" && plan.archive.length > 0 ? (
              <MenuItem onClick={() => props.actions.archive(plan.archive)}>
                {archiveLabel}
              </MenuItem>
            ) : null}
            {plan.delete.length > 0 ? (
              <MenuItem
                variant="destructive"
                onClick={() => props.actions.deleteThreads(plan.delete)}
              >
                {deleteLabel}
              </MenuItem>
            ) : null}
          </MenuPopup>
        </Menu>
      </div>
    </div>
  );
}
