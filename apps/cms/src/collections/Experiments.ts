import type { CollectionConfig } from "payload";

import { isAdminOrEditor, isStaffOrService } from "../access";
import { oneRunningExperimentPerControl } from "../hooks/experiments-one-running-guard";
import { experimentsRevalidate } from "../hooks/experiments-revalidate";
import { startTestEndpoint } from "../endpoints/startTest";
import { promoteVariantEndpoint } from "../endpoints/promoteVariant";
import { concludeTestWithoutPromotingEndpoint } from "../endpoints/concludeTestWithoutPromoting";
import { refreshAnalysisEndpoint } from "../endpoints/refreshAnalysis";
import { sameInBoth } from "../i18n";

/**
 * 008-ab-testing — one document per whole-page A/B test (data-model.md).
 * Variants are never stored here as an array: any `pages` document whose
 * `experimentOf` equals this document's `controlPage` id is a variant of
 * this test (single copy of the relationship, no array to keep in sync —
 * docs/ab-testing-exploration.md §5.3). `status` doubles as the "flag"
 * constitution Principle III requires: every commit up to the first
 * `running` row ships to `main` and stays provably inert.
 *
 * A losing (non-promoted) variant is never flagged with its own field —
 * "lost" is derived by joining `pages.experimentOf` against a `concluded`
 * experiment whose `winner` is a different page (Principle I: no field
 * that only restates data already present elsewhere).
 */
export const Experiments: CollectionConfig = {
  slug: "experiments",
  labels: { singular: { fr: "Test A/B", en: "A/B experiment" }, plural: { fr: "Tests A/B", en: "A/B experiments" } },
  admin: {
    group: { fr: "Rapports", en: "Reports" },
    useAsTitle: "name",
    listSearchableFields: ["name"],
    defaultColumns: ["name", "controlPage", "status", "startedAt", "analysis"],
    components: {
      beforeList: ["@/components/ExperimentsRunningBanner#default"],
      // 010-date-range-filters — independent slot from `beforeList` above,
      // no conflict (research.md §4).
      beforeListTable: [
        {
          path: "@/components/CollectionDateRangeFilter.client#default",
          clientProps: { fields: [{ name: "startedAt", label: { fr: "Début du test", en: "Test start" } }] },
        },
      ],
    },
  },
  access: {
    // 008-ab-testing — read must include the renderer's `isService` account
    // (`apps/web`'s bucketing lookup, research.md §2), same shape as
    // `Domains.ts`'s `read: isStaffOrService` — found live: the renderer was
    // silently 403'd on `/api/experiments` with plain `isAdminOrEditor`,
    // the exact class of bug `007-gtm-tagging` already hit once on
    // `settings`. Only read is widened; create/update/delete stay
    // editor/admin-only (FR-015).
    read: isStaffOrService,
    create: isAdminOrEditor,
    update: isAdminOrEditor,
    delete: isAdminOrEditor,
  },
  hooks: {
    beforeChange: [oneRunningExperimentPerControl],
    afterChange: [experimentsRevalidate],
  },
  endpoints: [startTestEndpoint, promoteVariantEndpoint, concludeTestWithoutPromotingEndpoint, refreshAnalysisEndpoint],
  fields: [
    { name: "name", type: "text", label: { fr: "Nom", en: "Name" }, required: true },
    {
      name: "controlPage",
      type: "relationship",
      label: { fr: "Page de contrôle", en: "Control Page" },
      relationTo: "pages",
      required: true,
      admin: { description: { fr: "La page testée.", en: "The page under test." } },
    },
    {
      name: "growthbookExperimentKey",
      type: "text",
      label: { fr: "Clé du test dans GrowthBook", en: "Growthbook Experiment Key" },
      admin: { description: { fr: "Rempli automatiquement au démarrage du test.", en: "Set automatically when the test starts." }, readOnly: true },
    },
    {
      name: "status",
      type: "select",
      label: { fr: "Statut", en: "Status" },
      required: true,
      defaultValue: "draft",
      options: [
        { label: { fr: "Brouillon", en: "Draft" }, value: "draft" },
        { label: { fr: "En cours", en: "Running" }, value: "running" },
        { label: { fr: "Terminé", en: "Concluded" }, value: "concluded" },
      ],
    },
    { name: "startedAt", type: "date", label: { fr: "Démarré le", en: "Started At" }, admin: { readOnly: true } },
    { name: "endedAt", type: "date", label: { fr: "Terminé le", en: "Ended At" }, admin: { readOnly: true } },
    {
      name: "winner",
      type: "relationship",
      label: { fr: "Gagnant", en: "Winner" },
      relationTo: "pages",
      admin: { description: { fr: "Rempli seulement quand le test se termine en promouvant une variante.", en: "Set only when the test concludes by promoting a variant." }, readOnly: true },
    },
    // 018-ab-significance (data-model.md) — GrowthBook's analysis, written
    // only by `refreshAnalysis` (hourly task, « Rafraîchir », conclusion).
    // Aggregates only, never a per-visitor value (FR-009).
    {
      name: "growthbookId",
      type: "text",
      label: { fr: "Identifiant GrowthBook", en: "Growthbook Id" },
      admin: { readOnly: true, description: { fr: "Identifiant de ce test dans GrowthBook, rempli quand il est déclaré.", en: "GrowthBook's id for this test, set when it is declared." } },
    },
    { name: "analysisStartedAt", type: "date", label: { fr: "Analyse démarrée le", en: "Analysis Started At" }, admin: { readOnly: true } },
    {
      name: "analysis",
      type: "json",
      label: sameInBoth("Verdict"),
      // Never edited or shown raw: only its one-line verdict in the list (FR-015).
      admin: { readOnly: true, condition: () => false, components: { Cell: "@/components/ExperimentVerdictCell#default" } },
    },
    { name: "analysisRefreshedAt", type: "date", label: { fr: "Analyse mise à jour le", en: "Analysis Refreshed At" }, admin: { readOnly: true } },
    { name: "analysisError", type: "text", admin: { readOnly: true, hidden: true } },
    {
      name: "resultsPanel",
      type: "ui",
      admin: {
        components: { Field: "@/components/ExperimentResultsPanel#default" },
      },
    },
  ],
};
