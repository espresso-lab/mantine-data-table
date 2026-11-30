import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Group,
  Menu,
  Modal,
  Skeleton,
  Stack,
  Tabs,
  Text,
  TitleOrder,
  Tooltip,
  UnstyledButton,
  VisuallyHidden,
} from "@mantine/core";
import { useDebouncedCallback, useElementSize, useMediaQuery } from "@mantine/hooks";
import { BaseEntity, useGetAll, useGetPage } from "../Hooks/useApi";
import React, { useEffect, useRef, useState } from "react";
import { CreateModal } from "./CreateModal";
import { IconChevronDown, IconChevronRight, IconPlus, IconRefresh, IconTrash } from "@tabler/icons-react";
import { DataTable as MantineDataTable, DataTableColumn, DataTableSortStatus, getValueAtPath } from "mantine-datatable";
import { UpdateModal } from "./UpdateModal.tsx";
import { DeleteModal, DeletePreview } from "./DeleteModal.tsx";
import { usePageState } from "../Hooks/usePageState.ts";
import { DataTablePagination, defaultQuery, footerProps, pageOf, pagingOf, ServerPaging } from "../utils/pagination";
import { sortData } from "../utils/sort";
import { applyFilters, Filter } from "../utils/filter";
import { matchesSearch } from "../utils/search";
import { closeOnOwnEscape } from "../utils/escape";
import { MobileCardList } from "./MobileCardList";
import { PageHeader } from "./PageHeader";
import { Crumb } from "./breadcrumbContext";
import { ActionsMenu, RowAction, RowActions } from "./RowActions";
import { SearchInput } from "./SearchInput";
import { hasRowActions } from "../utils/rowActions";

export type FieldType =
  | "text"
  | "number"
  | "boolean"
  | "custom"
  | "date"
  | "textarea";

export interface Field<T> {
  id: string;
  defaultValue?: T[keyof T];
  required?: boolean | ((values: Partial<T>) => boolean);
  step?: number;
  list: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
  type?: FieldType;
  placeholder?: string;
  conditional?: (values: Partial<T>) => boolean;
  render?: (
    values: T,
    setValues: (values: Partial<T>) => void,
    hideButtons: (value: boolean) => void,
    validationProps?: {
      error?: string;
      required?: boolean;
      errors?: Record<string, React.ReactNode>;
    },
  ) => React.ReactNode;
  column: DataTableColumn<T>;
}

export interface Action<T extends BaseEntity> {
  icon?: React.ReactNode;
  label: string;
  onClick: (records: T[]) => void;
  disabled?: (records: T[]) => boolean;
}

export interface TabOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  queryParams?: Record<string, string | number | boolean | null>;
  apiPath?: string;
  mutationApiPath?: string;
}

export interface StepConfig {
  label: string;
  description?: string;
}

export interface SearchConfig<T> {
  placeholder?: string;
  accessors?: string[];
  match?: (record: T, query: string) => boolean;
  value?: string;
  onChange?: (value: string) => void;
}

export interface DataTableProps<T extends BaseEntity> {
  title?: string | React.ReactNode;
  titleOrder?: TitleOrder;
  titleHint?: React.ReactNode;
  /** A function receives the count of all records the table pages through, the server's when it pages. */
  description?: React.ReactNode | ((page: { totalRecords: number }) => React.ReactNode);
  breadcrumbs?: Crumb[];
  crumb?: React.ReactNode;
  entityName?: string;
  recordLabel?: (record: T) => string;
  queryKey: (string | number)[];
  connectedQueryKeys?: (string | number)[][];
  apiPath: string;
  mutationApiPath?: string;
  queryParams?: Record<string, string | number | boolean | null>;
  filters?: Filter[];
  search?: boolean | SearchConfig<T>;
  toolbar?: React.ReactNode;
  buttons?: React.ReactNode[];
  /** Rare actions on the whole list: the ⋯ „Weitere Aktionen“, last in the header, after the create button. */
  moreActions?: RowAction[];
  topContent?: React.ReactNode;
  createButtonText?: string;
  actions?: Action<T>[];
  rowActions?: (record: T) => RowAction[];
  nested?: boolean;
  editAction?: (record: T) => { label?: string; icon?: React.ReactNode };
  onUpdate?: (values: T, record: T) => Promise<unknown>;
  selection?: boolean;
  /**
   * `true` loads every record and pages them in the browser; options set the page sizes, the first size and a
   * page the caller keeps. With `server` the table asks `apiPath` for one page at a time — by default `page`
   * (from 1), `size`, `sort` and `direction` of the sorted column, and `search` while its own search field holds
   * text — and reads `{ items, total }`; `query` and `read` adapt both to another API. The server then sorts and
   * searches; `filters` are not applied in the browser, pass what the server filters by as `queryParams`.
   */
  pagination?: boolean | DataTablePagination<T>;
  steps?: StepConfig[];
  fields: Field<T>[];
  defaultSort?: {
    field: string;
    direction: "asc" | "desc";
  };
  onSortChange?: (field: string, direction: "asc" | "desc") => void;
  tabs?: TabOption[];
  defaultTab?: string;
  activeTab?: string | null;
  onActiveTabChange?: (tabValue: string | null) => void;
  canUpdate?: (record: T) => boolean;
  canDelete?: (record: T) => boolean;
  showRefresh?: boolean;
  onRefresh?: () => void | Promise<unknown>;
  autoPoll?: number | ((records: T[]) => number | false);
  rowExpansion?: {
    allowMultiple?: boolean;
    expandable?: (record: T) => boolean;
    content: (record: T, isMobile: boolean) => React.ReactNode;
    expanded?: {
      recordIds: unknown[];
      onRecordIdsChange: (recordIds: unknown[]) => void;
    };
  };
  onRowClick?: (params: { record: T; index: number; event: React.MouseEvent }) => void;
  /** Rows that `onRowClick` opens; the others keep the default cursor and ignore a click. */
  isRecordClickable?: (record: T) => boolean;
  /** Rows offered for selection; the others cannot be picked for bulk actions. */
  isRecordSelectable?: (record: T) => boolean;
  mobileCards?: boolean;
  noRecordsText?: string;
  deleteConfirmMessage?: (records: T[]) => React.ReactNode;
  /** Asked when the delete dialog opens: its text and the records that may go. „Löschen“ stays disabled while it runs and when none may go. */
  deletePreview?: (records: T[]) => Promise<DeletePreview<T>>;
  editRecordId?: string | null;
  onEditRecordIdChange?: (id: string | null) => void;
}

export function DataTable<T extends BaseEntity>({
  title,
  titleOrder = 4,
  titleHint,
  description,
  breadcrumbs,
  crumb,
  entityName,
  recordLabel,
  queryKey,
  connectedQueryKeys,
  apiPath,
  mutationApiPath,
  buttons,
  moreActions = [],
  topContent,
  fields,
  selection,
  pagination,
  filters,
  search,
  toolbar,
  actions,
  rowActions,
  nested = false,
  editAction,
  onUpdate,
  steps,
  defaultSort,
  onSortChange,
  createButtonText,
  queryParams,
  tabs,
  defaultTab,
  activeTab: controlledActiveTab,
  onActiveTabChange,
  canUpdate,
  canDelete,
  showRefresh = !nested,
  onRefresh,
  autoPoll,
  rowExpansion,
  onRowClick,
  isRecordClickable,
  isRecordSelectable,
  mobileCards = false,
  noRecordsText,
  deleteConfirmMessage,
  deletePreview,
  editRecordId,
  onEditRecordIdChange,
}: DataTableProps<T>) {
  const isMobile = useMediaQuery("(max-width: 48em)");
  const { ref: rootRef, width: rootWidth } = useElementSize();
  const cardsOnly = nested && mobileCards && rootWidth > 0 && rootWidth < 600;
  const paginationOptions: DataTablePagination<T> = typeof pagination === "object" ? pagination : {};
  const serverPaging: ServerPaging<T> | undefined =
    paginationOptions.server === true ? {} : paginationOptions.server || undefined;
  const server = !!serverPaging;
  const [internalActiveTab, setInternalActiveTab] = useState<string | null>(
    defaultTab || (tabs && tabs.length > 0 ? tabs[0].value : null),
  );

  const activeTab =
    controlledActiveTab !== undefined ? controlledActiveTab : internalActiveTab;

  const currentTab = tabs?.find((tab) => tab.value === activeTab);
  const currentTabParams = currentTab?.queryParams || {};
  const effectiveApiPath = currentTab?.apiPath ?? apiPath;
  const effectiveMutationApiPath = currentTab?.mutationApiPath ?? mutationApiPath ?? effectiveApiPath;
  const pageState = usePageState(paginationOptions, JSON.stringify([effectiveApiPath, queryParams ?? {}, currentTabParams]));

  const handleTabChange = (value: string | null) => {
    if (controlledActiveTab === undefined) {
      setInternalActiveTab(value);
    }
    pageState.setPage(1);
    if (onActiveTabChange) {
      onActiveTabChange(value);
    }
  };

  const searchConfig: SearchConfig<T> | undefined = search === true ? {} : search || undefined;
  const [internalQuery, setInternalQuery] = useState("");
  const query = searchConfig?.value ?? internalQuery;
  const ownsSearch = !!searchConfig && !searchConfig.onChange;
  const [serverQuery, setServerQuery] = useState("");
  const searchServer = useDebouncedCallback((value: string) => {
    setServerQuery(value);
    pageState.setPage(1);
  }, 300);
  const searchAccessors =
    searchConfig?.accessors ??
    fields.filter((field) => field.list && field.column && !field.column.hidden).map((field) => String(field.column.accessor));

  const [sortStatus, setSortStatus] = useState<DataTableSortStatus<T>>({
    columnAccessor: defaultSort?.field ?? fields[0].id,
    direction: defaultSort?.direction ?? "desc",
  });

  const allQueryParams: Record<string, string | number | boolean | null | undefined> = {
    ...queryParams,
    ...currentTabParams,
    ...(serverPaging &&
      (serverPaging.query ?? defaultQuery)({
        page: pageState.page,
        size: pageState.recordsPerPage,
        sort: String(sortStatus.columnAccessor),
        direction: sortStatus.direction,
        search: ownsSearch && serverQuery ? serverQuery : undefined,
      })),
  };

  const queryString: string = allQueryParams
    ? "?" +
      Object.entries(allQueryParams)
        .filter(([, value]) => value !== null && value !== undefined)
        .map(([key, value]) => `${key}=${encodeURIComponent(value ?? "")}`)
        .join("&")
    : "";

  const effectiveQueryKey = activeTab ? [...queryKey, activeTab] : queryKey;

  const list = useGetAll<T>(effectiveApiPath + queryString, effectiveQueryKey, !server);
  const paged = useGetPage<T>(effectiveApiPath + queryString, [...effectiveQueryKey, queryString], server, serverPaging?.read);
  const { isLoading, isError, refetch } = server ? paged : list;
  const allData = server ? paged.data?.items : list.data;

  const filteredData = server
    ? (allData ?? [])
    : applyFilters(Array.isArray(allData) ? allData : [], filters).filter(
        (record) =>
          !ownsSearch ||
          (searchConfig.match ? !query.trim() || searchConfig.match(record, query) : matchesSearch(record, query, searchAccessors)),
      );

  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshRef = useRef<() => void | Promise<unknown>>(() => {});
  useEffect(() => {
    refreshRef.current = onRefresh ?? (() => refetch());
  });
  const pollInterval =
    typeof autoPoll === "function"
      ? autoPoll(Array.isArray(allData) ? allData : [])
      : (autoPoll ?? false);
  useEffect(() => {
    if (!pollInterval) return;
    const id = setInterval(() => {
      Promise.resolve(refreshRef.current()).catch(() => {});
    }, pollInterval);
    return () => clearInterval(id);
  }, [pollInterval]);

  const refresh = async () => {
    if (!onRefresh) {
      refetch();
      return;
    }
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSortChange = (newSortStatus: DataTableSortStatus<T>) => {
    setSortStatus(newSortStatus);
    pageState.setPage(1);
    if (onSortChange) {
      onSortChange(String(newSortStatus.columnAccessor), newSortStatus.direction);
    }
  };

  const sortedData = server
    ? filteredData
    : sortData(filteredData, sortStatus.columnAccessor as keyof T, sortStatus.direction);

  const totalRecords = server ? (paged.data?.total ?? 0) : sortedData.length;
  const paging = pagingOf(pageState, totalRecords);
  const pastTheEnd = server && !!paged.data && !paged.isPlaceholderData && pageState.page > paging.page;
  useEffect(() => {
    if (pastTheEnd) pageState.setPage(paging.page);
  });

  const handleQueryChange = (value: string) => {
    if (searchConfig?.onChange) {
      searchConfig.onChange(value);
    } else {
      setInternalQuery(value);
    }
    if (server) {
      searchServer(value.trim());
    } else {
      pageState.setPage(1);
    }
  };

  const records = pagination && !server ? pageOf(sortedData, paging) : sortedData;

  const [pickedRecords, setSelectedRecords] = useState<T[]>([]);
  const selectedRecords = pickedRecords.flatMap((picked) => {
    const current = (Array.isArray(allData) ? allData : []).find(({ id }) => id === picked.id);
    return current && (isRecordSelectable?.(current) ?? true) ? [current] : [];
  });
  const [selectionTab, setSelectionTab] = useState(activeTab);
  const [editRecord, setEditRecord] = useState<T | null>(null);
  const [deleteRecords, setDeleteRecords] = useState<T[]>([]);
  const bulkMenuTarget = useRef<HTMLButtonElement>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  if (selectionTab !== activeTab) {
    setSelectionTab(activeTab);
    setSelectedRecords([]);
  }

  const hasCreateField = fields.some((field) => field.create);
  const hasUpdateField = fields.some((field) => field.update);
  const hasDeleteField = fields.some((field) => field.delete);

  const canEditRecord = (record: T) => hasUpdateField && (canUpdate ? canUpdate(record) : true);
  const canDeleteRecord = (record: T) => hasDeleteField && (canDelete ? canDelete(record) : true);

  const singular = entityName ?? "Eintrag";
  const createVerb = nested ? "hinzufügen" : "anlegen";


  const [internalExpandedIds, setInternalExpandedIds] = useState<unknown[]>([]);
  const expandedRecordIds = rowExpansion?.expanded?.recordIds ?? internalExpandedIds;
  const handleExpandedRecordIdsChange = rowExpansion?.expanded?.onRecordIdsChange ?? setInternalExpandedIds;

  const toggleExpanded = (id: unknown) => {
    if (expandedRecordIds.includes(id)) {
      handleExpandedRecordIdsChange(expandedRecordIds.filter((x) => x !== id));
    } else {
      handleExpandedRecordIdsChange(rowExpansion?.allowMultiple ? [...expandedRecordIds, id] : [id]);
    }
  };

  const firstColumnIndex = fields.findIndex((field) => field.list && field.column && !field.column.hidden);
  const expansionFields: Field<T>[] =
    rowExpansion && firstColumnIndex >= 0
      ? fields.map((field, index) => {
          if (index !== firstColumnIndex) return field;
          const originalRender = field.column.render;
          return {
            ...field,
            column: {
              ...field.column,
              render: (record: T, recordIndex: number) => {
                const expandable = rowExpansion.expandable ? rowExpansion.expandable(record) : true;
                const expanded = expandedRecordIds.includes(record.id);
                return (
                  <Group gap="xs" wrap="nowrap" align="center">
                    {expandable ? (
                      <UnstyledButton
                        aria-label={expanded ? "Zuklappen" : "Aufklappen"}
                        aria-expanded={expanded}
                        onClick={(e: React.MouseEvent) => {
                          e.stopPropagation();
                          toggleExpanded(record.id);
                        }}
                        style={{
                          display: "inline-flex",
                          flexShrink: 0,
                          padding: 4,
                          margin: -4,
                          borderRadius: "var(--mantine-radius-sm)",
                        }}
                      >
                        <IconChevronRight
                          size={16}
                          style={{
                            color: "var(--mantine-primary-color-filled)",
                            transform: expanded ? "rotate(90deg)" : undefined,
                            transition: "transform 200ms ease",
                          }}
                        />
                      </UnstyledButton>
                    ) : (
                      <Box w={16} style={{ flexShrink: 0 }} />
                    )}
                    {originalRender
                      ? originalRender(record, recordIndex)
                      : String(getValueAtPath(record, field.column.accessor) ?? "")}
                  </Group>
                );
              },
            },
          };
        })
      : fields;

  const [handledEditRecordId, setHandledEditRecordId] = useState<string | null>(null);

  if (!editRecordId && handledEditRecordId !== null) {
    setHandledEditRecordId(null);
  } else if (editRecordId && editRecordId !== handledEditRecordId) {
    const record = sortedData.find((r) => r.id === editRecordId);
    if (record) {
      setHandledEditRecordId(editRecordId);
      setEditRecord(record);
    }
  }

  useEffect(() => {
    if (editRecordId && editRecordId === handledEditRecordId) onEditRecordIdChange?.(null);
  }, [editRecordId, handledEditRecordId, onEditRecordIdChange]);

  const rowActionsOf = (record: T) => ({
    actions: rowActions?.(record) ?? [],
    onEdit: canEditRecord(record) ? () => setEditRecord(record) : undefined,
    editLabel: editAction?.(record).label,
    editIcon: editAction?.(record).icon,
    onDelete: canDeleteRecord(record) ? () => setDeleteRecords([record]) : undefined,
  });

  const showsRowActions = (Array.isArray(allData) ? allData : []).some((record) => hasRowActions(rowActionsOf(record)));
  const rowActionsColumn: DataTableColumn<T> = {
    accessor: "__rowActions",
    title: <VisuallyHidden>Aktionen</VisuallyHidden>,
    textAlign: "right",
    noWrap: true,
    render: (record: T) => <RowActions name={recordLabel?.(record)} {...rowActionsOf(record)} />,
  };
  const columns = [
    ...expansionFields.map((field) => field.column),
    ...(showsRowActions ? [rowActionsColumn] : []),
  ];

  const clickable = (record: T) => !!onRowClick && (isRecordClickable?.(record) ?? true);
  const handleRowClick =
    onRowClick &&
    ((params: { record: T; index: number; event: React.MouseEvent }) => {
      if (clickable(params.record)) onRowClick(params);
    });

  const cardActionsOf = (record: T) => {
    const own = rowActionsOf(record);
    const bulk: RowAction[] = (actions ?? [])
      .filter((action) => !action.disabled?.([record]) && !own.actions.some((rowAction) => rowAction.label === action.label))
      .map((action) => ({
        label: action.label,
        icon: action.icon,
        onClick: () => action.onClick([record]),
      }));
    return { ...own, name: recordLabel?.(record), actions: [...own.actions, ...bulk] };
  };

  const bulkDeletable = hasDeleteField && selectedRecords.length > 0 && selectedRecords.every(canDeleteRecord);
  const showsBulkMenu = !!selection && selectedRecords.length > 0 && ((actions ?? []).length > 0 || bulkDeletable);
  const runFromBulkMenu = (run: () => void) => () => {
    bulkMenuTarget.current?.focus();
    run();
  };

  const headerActions = (
    <>
      {showRefresh && (
        <Tooltip label="Aktualisieren">
          <ActionIcon
            variant="subtle"
            color="gray"
            size="input-sm"
            loading={isRefreshing}
            onClick={refresh}
            aria-label="Aktualisieren"
          >
            <IconRefresh size={18} />
          </ActionIcon>
        </Tooltip>
      )}
      {buttons}
      {showsBulkMenu && !cardsOnly && (
        <Box {...(mobileCards ? { visibleFrom: "sm" } : {})}>
          <Menu>
            <Menu.Target>
              <Button ref={bulkMenuTarget} variant="default" rightSection={<IconChevronDown size={16} />}>
                {selectedRecords.length} ausgewählt
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              {(actions ?? []).map((action) => (
                <Menu.Item
                  key={action.label}
                  leftSection={action.icon}
                  onClick={runFromBulkMenu(() => action.onClick(selectedRecords))}
                  disabled={action.disabled?.(selectedRecords) ?? false}
                >
                  {action.label}
                </Menu.Item>
              ))}
              {bulkDeletable && (actions ?? []).length > 0 && <Menu.Divider />}
              {bulkDeletable && (
                <Menu.Item
                  color="red"
                  leftSection={<IconTrash size={16} />}
                  onClick={runFromBulkMenu(() => setDeleteRecords(selectedRecords))}
                >
                  Löschen
                </Menu.Item>
              )}
            </Menu.Dropdown>
          </Menu>
        </Box>
      )}
      {hasCreateField && (
        <Button
          variant={nested ? "light" : undefined}
          size={nested ? "xs" : undefined}
          leftSection={<IconPlus size={nested ? 14 : 16} />}
          onClick={() => setCreateModalOpen(true)}
          disabled={isLoading}
        >
          {createButtonText ?? `${singular} ${createVerb}`}
        </Button>
      )}
      {moreActions.length > 0 && <ActionsMenu actions={moreActions} size={nested ? undefined : "input-sm"} />}
    </>
  );

  const closeEdit = () => setEditRecord(null);
  const closeDelete = () => setDeleteRecords([]);
  const deselect = (deleted: T[]) =>
    setSelectedRecords((current) => current.filter((record) => !deleted.some(({ id }) => id === record.id)));

  const emptyText = noRecordsText ?? (query.trim() ? `Keine Treffer für „${query.trim()}“` : "Keine Einträge gefunden");

  return (
    <Stack gap="md" ref={rootRef}>
      {title ? (
        <PageHeader
          title={title}
          order={titleOrder}
          description={typeof description === "function" ? (isLoading ? undefined : description({ totalRecords })) : description}
          breadcrumbs={breadcrumbs}
          crumb={crumb}
          hint={titleHint}
          actions={headerActions}
        />
      ) : (
        <Group justify="flex-end" gap="xs" wrap="wrap">
          {headerActions}
        </Group>
      )}

      {topContent}

      {tabs && tabs.length > 0 && (
        <Tabs value={activeTab} onChange={handleTabChange}>
          <Tabs.List>
            {tabs.map((tab) => (
              <Tabs.Tab
                key={tab.value}
                value={tab.value}
                leftSection={tab.icon}
              >
                {tab.label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>
      )}

      {(searchConfig || toolbar) && (
        <Group gap="xs" wrap="wrap" align="center">
          {searchConfig && (
            <SearchInput value={query} onChange={handleQueryChange} placeholder={searchConfig.placeholder} />
          )}
          {toolbar}
        </Group>
      )}

      {isError && (
        <Alert color="red" title={typeof title === "string" ? `${title} nicht geladen` : "Einträge nicht geladen"}>
          <Button variant="default" size="xs" leftSection={<IconRefresh size={14} />} onClick={() => refetch()}>
            Erneut laden
          </Button>
        </Alert>
      )}

      {isLoading && (
        <Stack>
          <Skeleton height={40} />
          {Array(nested ? 2 : 5)
            .fill(0)
            .map((_, index) => (
              <Skeleton key={`skeleton-${index}`} height={35} />
            ))}
        </Stack>
      )}

      {!isLoading && nested && !isError && totalRecords === 0 && (
        <Text size="sm" c="dimmed">
          {emptyText}
        </Text>
      )}

      {!isLoading && (!isError || allData !== undefined) && !(nested && totalRecords === 0) && (
        <>
          {!cardsOnly && (
          <Box {...(mobileCards ? { visibleFrom: "sm" } : {})}>
            {/* @ts-expect-error - conditional pagination spread not compatible with strict prop types */}
            <MantineDataTable
              withTableBorder
              borderRadius="md"
              highlightOnHover
              verticalSpacing="sm"
              horizontalSpacing="md"
              minHeight={nested ? 0 : 150}
              pinLastColumn={showsRowActions}
              records={records}
              sortStatus={sortStatus}
              onSortStatusChange={handleSortChange}
              {...(selection && {
                selectedRecords,
                onSelectedRecordsChange: setSelectedRecords,
                ...(isRecordSelectable && { isRecordSelectable: (record: T) => isRecordSelectable(record) }),
              })}
              {...(pagination && totalRecords > 0 && footerProps(paging))}
              fetching={server && paged.isPlaceholderData}
              {...(rowExpansion && {
                rowExpansion: {
                  allowMultiple: rowExpansion.allowMultiple ?? false,
                  trigger: onRowClick ? "never" : "click",
                  content: ({ record }: { record: T }) => (
                    <Box bg="var(--mantine-color-body)" pos="sticky" left={0} w="100cqw" p="md" style={{ zIndex: 1 }}>
                      {rowExpansion.content(record, false)}
                    </Box>
                  ),
                  expanded: { recordIds: expandedRecordIds, onRecordIdsChange: handleExpandedRecordIdsChange },
                  ...(rowExpansion.expandable && {
                    expandable: ({ record }: { record: T }) => rowExpansion.expandable!(record),
                  }),
                },
              })}
              columns={columns}
              noRecordsText={emptyText}
              onRowClick={handleRowClick}
              rowStyle={(record) => (onRowClick && !clickable(record) ? { cursor: "default" } : undefined)}
              style={{ containerType: "inline-size", ...(onRowClick && { cursor: "pointer" }) }}
            />
          </Box>
          )}

          {mobileCards && (
            <Box {...(cardsOnly ? {} : { hiddenFrom: "sm" })}>
              <MobileCardList
                records={records}
                fields={expansionFields}
                onRowClick={handleRowClick}
                isRecordClickable={isRecordClickable}
                noRecordsText={emptyText}
                variant={nested ? "nested" : "surface"}
                sort={nested ? undefined : {
                  field: String(sortStatus.columnAccessor),
                  direction: sortStatus.direction,
                  onSortChange: (field, direction) => {
                    handleSortChange({ columnAccessor: field as keyof T, direction });
                  },
                }}
                {...(pagination && totalRecords > 0 && { pagination: paging })}
                {...(rowExpansion && {
                  rowExpansion: {
                    content: rowExpansion.content,
                    expanded: { recordIds: expandedRecordIds, onRecordIdsChange: handleExpandedRecordIdsChange },
                    ...(rowExpansion.expandable && { expandable: rowExpansion.expandable }),
                  },
                })}
                cardActions={cardActionsOf}
              />
            </Box>
          )}
        </>
      )}

      <Modal
        opened={editRecord !== null}
        onClose={closeEdit}
        closeOnEscape={false}
        onKeyDown={closeOnOwnEscape(closeEdit)}
        title={`${singular} bearbeiten`}
        fullScreen={isMobile}
      >
        {editRecord && (
          <UpdateModal<T>
            fields={fields.filter((field) => field.update)}
            queryKey={queryKey}
            connectedQueryKeys={connectedQueryKeys}
            apiPath={effectiveMutationApiPath}
            id={editRecord.id}
            onClose={closeEdit}
            steps={steps}
            record={editRecord}
            onUpdate={onUpdate ? (values) => onUpdate(values, editRecord) : undefined}
          />
        )}
      </Modal>

      <Modal
        opened={deleteRecords.length > 0}
        onClose={closeDelete}
        closeOnEscape={false}
        onKeyDown={closeOnOwnEscape(closeDelete)}
        title={deleteRecords.length > 1 ? `${deleteRecords.length} Einträge löschen?` : `${singular} löschen?`}
        centered
      >
        {deleteRecords.length > 0 && (
          <DeleteModal<T>
            onClose={closeDelete}
            onDeleted={deselect}
            queryKey={queryKey}
            connectedQueryKeys={connectedQueryKeys}
            apiPath={effectiveMutationApiPath}
            selectedRecords={deleteRecords}
            confirmMessage={deleteConfirmMessage}
            preview={deletePreview}
            recordLabel={recordLabel}
          />
        )}
      </Modal>

      <Modal
        opened={createModalOpen}
        onClose={() => {
          setCreateModalOpen(false);
        }}
        closeOnEscape={false}
        onKeyDown={closeOnOwnEscape(() => setCreateModalOpen(false))}
        title={`${singular} ${createVerb}`}
        fullScreen={isMobile}
      >
        <CreateModal<T>
          queryKey={queryKey}
          connectedQueryKeys={connectedQueryKeys}
          apiPath={effectiveMutationApiPath}
          onClose={() => {
            setCreateModalOpen(false);
          }}
          fields={fields.filter((field) => field.create)}
          steps={steps}
          submitLabel={nested ? "Hinzufügen" : "Anlegen"}
        />
      </Modal>
    </Stack>
  );
}
