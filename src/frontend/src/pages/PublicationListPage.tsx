import { EmptyState } from "@/components/EmptyState";
import { ErrorMessage } from "@/components/ErrorMessage";
import { PageHeader } from "@/components/PageHeader";
import { PublicLayout } from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { usePublicationAccounts } from "@/lib/backend";
import type { PublicationAccount } from "@/lib/backend";
import { BANK_NAME } from "@/lib/branding";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Search,
  Users,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useDeferredValue, useMemo, useState } from "react";

const MAX_VISIBLE_PUBLICATION_ROWS = 500;

function TableSkeleton() {
  return (
    <div className="space-y-2">
      {["sk1", "sk2", "sk3", "sk4", "sk5", "sk6", "sk7", "sk8"].map((k) => (
        <div key={k} className="flex gap-4 px-4 py-3">
          <Skeleton className="h-5 flex-1" />
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-5 w-28" />
        </div>
      ))}
    </div>
  );
}

function AccountRow({
  account,
  index,
}: { account: PublicationAccount; index: number }) {
  return (
    <tr
      className={`border-b border-border transition-colors hover:bg-muted/30 ${
        index % 2 === 0 ? "bg-card" : "bg-background"
      }`}
      data-ocid={`publication.item.${index + 1}`}
    >
      <td className="px-5 py-3.5 text-sm text-foreground font-medium">
        {account.accountName}
      </td>
      <td className="px-5 py-3.5 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
          {account.branch}
        </span>
      </td>
      <td className="px-5 py-3.5 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <CalendarDays
            className="w-3.5 h-3.5 flex-shrink-0"
            aria-hidden="true"
          />
          {account.dateOfDormancy}
        </span>
      </td>
    </tr>
  );
}

function AccountCard({
  account,
  index,
}: { account: PublicationAccount; index: number }) {
  return (
    <div
      className="bg-card border border-border rounded-lg p-4 shadow-sm"
      data-ocid={`publication.item.${index + 1}`}
    >
      <p className="font-semibold text-foreground text-sm">
        {account.accountName}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Building2 className="w-3 h-3" aria-hidden="true" />
          <span>
            <span className="font-semibold text-foreground/80">Branch:</span>{" "}
            {account.branch}
          </span>
        </span>
        <span className="flex items-center gap-1">
          <CalendarDays className="w-3 h-3" aria-hidden="true" />
          <span>
            <span className="font-semibold text-foreground/80">Dormancy Date:</span>{" "}
            {account.dateOfDormancy}
          </span>
        </span>
      </div>
    </div>
  );
}

export default function PublicationListPage() {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const {
    data: accounts = [],
    isLoading,
    isError,
    error,
  } = usePublicationAccounts();

  const searchableAccounts = useMemo(
    () =>
      accounts.map((account) => ({
        account,
        searchKey: account.accountName.toLowerCase(),
      })),
    [accounts],
  );

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return accounts;

    return searchableAccounts
      .filter((entry) => entry.searchKey.includes(q))
      .map((entry) => entry.account);
  }, [accounts, deferredSearch, searchableAccounts]);
  const visibleAccounts = useMemo(
    () => filtered.slice(0, MAX_VISIBLE_PUBLICATION_ROWS),
    [filtered],
  );
  const isTrimmed = filtered.length > MAX_VISIBLE_PUBLICATION_ROWS;

  return (
    <PublicLayout>
      <section className="bg-card border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
          <div className="mb-4 rounded-2xl border border-primary/15 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">
                  What To Do Next
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  If your name appears here, use the Reactivation Portal to begin
                  your request online or visit the nearest branch for assistance.
                </p>
              </div>
              <Link to="/reactivation" className="self-start sm:self-auto">
                <Button
                  size="sm"
                  className="gap-2"
                  data-ocid="publication.helper.reactivation_button"
                >
                  Open Reactivation Portal
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>

          <PageHeader
            eyebrow="Official Notice"
            title="Dormant Account Publication List"
            description={`${BANK_NAME} - accounts that have been dormant as required by Bank of Ghana guidelines. If your account appears here, please visit the nearest branch or use the Reactivation Portal.`}
            actions={
              !isLoading && !isError && accounts.length > 0 ? (
                <Badge
                  variant="secondary"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm"
                >
                  <Users className="w-3.5 h-3.5" />
                  {visibleAccounts.length} shown / {filtered.length} matched
                </Badge>
              ) : null
            }
          />

          <div className="mt-4 flex flex-col gap-3">
            <div className="relative max-w-md">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                placeholder="Search by customer name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
                data-ocid="publication.search_input"
                aria-label="Search accounts by customer name"
              />
            </div>

            {!isLoading && !isError && accounts.length > 0 && (
              <div className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/25 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {visibleAccounts.length}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-foreground">
                    {filtered.length}
                  </span>{" "}
                  matching account{filtered.length !== 1 ? "s" : ""} shown from{" "}
                  <span className="font-semibold text-foreground">
                    {accounts.length}
                  </span>{" "}
                  total.
                </div>
                {search.trim() ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSearch("")}
                    className="self-start px-0 text-primary hover:text-primary sm:self-auto sm:px-3"
                    data-ocid="publication.clear_search_button"
                  >
                    Clear search
                  </Button>
                ) : null}
              </div>
            )}
          </div>

          {isTrimmed && (
            <div className="mt-4 rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
              Showing the first{" "}
              <span className="font-semibold text-foreground">
                {MAX_VISIBLE_PUBLICATION_ROWS}
              </span>{" "}
              matches to keep the browser fast. Search still checks the full
              uploaded Excel file.
            </div>
          )}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
        {isError && (
          <ErrorMessage
            title="Failed to load publication list"
            message={
              error instanceof Error ? error.message : "Please try again later."
            }
            className="mb-6"
          />
        )}

        {isLoading ? (
          <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
            <div className="px-5 py-3 border-b border-border bg-muted/40">
              <Skeleton className="h-4 w-64" />
            </div>
            <TableSkeleton />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={
              search
                ? "No accounts match your search"
                : "No accounts published yet"
            }
            description={
              search
                ? `No results for "${deferredSearch}". Try a different name.`
                : "The publication list is currently empty. Please check back later."
            }
            action={
              search ? (
                <Button variant="outline" onClick={() => setSearch("")}>
                  Clear search
                </Button>
              ) : (
                <Link to="/reactivation">
                  <Button>Open Reactivation Portal</Button>
                </Link>
              )
            }
            data-ocid="publication.empty_state"
          />
        ) : (
          <>
            <div className="hidden sm:block bg-card border border-border rounded-xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table
                  className="w-full"
                  aria-label="Dormant accounts publication list"
                >
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      <th
                        scope="col"
                        className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                      >
                        Name of Customer
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                      >
                        Branch Name
                      </th>
                      <th
                        scope="col"
                        className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                      >
                        Date of Dormancy
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleAccounts.map((account, i) => (
                      <AccountRow
                        key={`${account.accountName}-${account.branch}-${account.dateOfDormancy}-${i}`}
                        account={account}
                        index={i}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-5 py-3 border-t border-border bg-muted/30 text-xs text-muted-foreground">
                Showing{" "}
                <span className="font-semibold text-foreground">
                  {visibleAccounts.length}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-foreground">
                  {filtered.length}
                </span>{" "}
                matching accounts from{" "}
                <span className="font-semibold text-foreground">
                  {accounts.length}
                </span>{" "}
                accounts
              </div>
            </div>

            <div className="sm:hidden space-y-3" data-ocid="publication.list">
              {visibleAccounts.map((account, i) => (
                <AccountCard
                  key={`${account.accountName}-${account.branch}-${account.dateOfDormancy}-${i}`}
                  account={account}
                  index={i}
                />
              ))}
              <p className="text-center text-xs text-muted-foreground pt-2">
                Showing {visibleAccounts.length} of {filtered.length} matching
                accounts from {accounts.length} total
              </p>
            </div>
          </>
        )}
      </section>
    </PublicLayout>
  );
}
