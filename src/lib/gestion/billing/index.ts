import "server-only";
import { database } from "../db";
import { BillingStore } from "./store";
import { renderBillingPdf } from "./pdf";
export function billing() { return new BillingStore(database(), renderBillingPdf); }
