import { z } from "zod";

export const passwordSchema = z.string().min(10, "At least 10 characters").regex(/[A-Z]/, "Add an uppercase letter").regex(/[a-z]/, "Add a lowercase letter").regex(/\d/, "Add a number");
