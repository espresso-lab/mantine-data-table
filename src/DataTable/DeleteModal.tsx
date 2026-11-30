import { Alert, Button, Group, Skeleton, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { BaseEntity, useDeleteOne } from "../Hooks/useApi";
import { ReactNode, useEffect, useRef, useState } from "react";

/** What deleting the chosen records would do: the text of the dialog and the records that may actually go. */
export interface DeletePreview<T> {
  message: ReactNode;
  deletable: T[];
  /** The confirm button's verb when it does something other than delete, such as „Deaktivieren“. */
  confirmLabel?: string;
}

export interface DeleteModalProps<T> {
  onClose: () => void;
  onDeleted?: (records: T[]) => void;
  queryKey: (string | number)[];
  connectedQueryKeys?: (string | number)[][];
  apiPath: string;
  selectedRecords: T[];
  confirmMessage?: (records: T[]) => ReactNode;
  preview?: (records: T[]) => Promise<DeletePreview<T>>;
  recordLabel?: (record: T) => string;
}

const IRREVERSIBLE = "Das lässt sich nicht rückgängig machen.";

function defaultMessage<T>(records: T[], recordLabel?: (record: T) => string) {
  if (records.length > 1) return `${records.length} Einträge werden gelöscht. ${IRREVERSIBLE}`;
  return recordLabel
    ? `„${recordLabel(records[0])}“ wird gelöscht. ${IRREVERSIBLE}`
    : `Der Eintrag wird gelöscht. ${IRREVERSIBLE}`;
}

export function DeleteModal<T extends BaseEntity>({
  queryKey,
  connectedQueryKeys,
  apiPath,
  onClose,
  onDeleted,
  selectedRecords,
  confirmMessage,
  preview,
  recordLabel,
}: DeleteModalProps<T>) {
  const { mutateAsync: del } = useDeleteOne(apiPath, queryKey, connectedQueryKeys);

  const [records, setRecords] = useState<T[]>(selectedRecords);
  const [failures, setFailures] = useState<string[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);
  const cancelButton = useRef<HTMLButtonElement>(null);

  const check = useQuery({
    queryKey: [...queryKey, "delete-preview", ...selectedRecords.map((record) => String(record.id))],
    queryFn: () => (preview ? preview(selectedRecords) : Promise.resolve(null)),
    enabled: !!preview,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  useEffect(() => {
    if (!records.length) {
      onClose();
    }
  }, [onClose, records]);

  useEffect(() => {
    if (failures.length) cancelButton.current?.focus();
  }, [failures]);

  if (!records.length) {
    return <></>;
  }

  const checking = !!preview && check.isPending;
  const deletable = check.data
    ? records.filter((record) => check.data?.deletable.some((allowed) => allowed.id === record.id))
    : records;

  const message = () => {
    if (checking) {
      return (
        <Stack gap={4}>
          <Skeleton height={14} />
          <Skeleton height={14} width="70%" />
        </Stack>
      );
    }
    if (check.data && !failures.length) return check.data.message;
    const fallback = confirmMessage ? confirmMessage(records) : defaultMessage(records, recordLabel);
    if (!check.isError) return fallback;
    return (
      <Stack gap="xs">
        {fallback}
        <Text size="sm" c="dimmed">
          Was beim Löschen mitgelöscht wird, ließ sich nicht prüfen.
        </Text>
      </Stack>
    );
  };

  return (
    <>
      {failures.length > 0 && (
        <Alert
          color="red"
          mb="sm"
          title={
            records.length === 1
              ? "1 Eintrag wurde nicht gelöscht"
              : `${records.length} Einträge wurden nicht gelöscht`
          }
        >
          {failures.map((failure) => (
            <Text key={failure} size="sm">
              {failure}
            </Text>
          ))}
        </Alert>
      )}

      <Text component="div" size="sm">
        {message()}
      </Text>
      <Group mt="md" justify="flex-end" gap="xs">
        <Button ref={cancelButton} onClick={onClose} variant="default" disabled={isDeleting}>
          Abbrechen
        </Button>
        <Button
          color="red"
          loading={isDeleting}
          disabled={checking || deletable.length === 0}
          onClick={async () => {
            setIsDeleting(true);
            const results = await Promise.allSettled(
              deletable.map((record) => del(record.id)),
            );
            const failed = deletable.filter((_, index) => results[index].status === "rejected");
            const reasons = results.flatMap((result) =>
              result.status === "rejected" ? [result.reason] : [],
            );
            onDeleted?.(deletable.filter((_, index) => results[index].status === "fulfilled"));
            setRecords(failed);
            setFailures([
              ...new Set(
                reasons.map((reason) =>
                  reason instanceof Error ? reason.message : String(reason),
                ),
              ),
            ]);
            setIsDeleting(false);
          }}
        >
          {check.data?.confirmLabel ?? "Löschen"}
        </Button>
      </Group>
    </>
  );
}
