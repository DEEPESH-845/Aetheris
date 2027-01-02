# Product

## Register

product

## Users

Security engineers and SOC analysts who place decoys on their network and answer the alerts.
Most days they do not open Aetheris. When an alert arrives they need to see within seconds who got in, what they did, and what to check next.
Secondary users are security leads and buyers evaluating the platform from the marketing site and pricing page.

## Product Purpose

Aetheris runs decoy servers that tell a team when someone is inside its network.
A decoy looks like a server worth breaking into. Nobody has a reason to touch it, so a login on it is worth an alert.
It records what the intruder typed and downloaded, matches that to known attacker techniques, and alerts the team by email or Slack.
It records and alerts. It does not block attacks, and it does not move attackers out of production systems.
The dashboard opens on a model of the customer's network with their decoys on it, and walks a new customer through placing, starting and testing the first one.
It also shows sensors, recorded sessions with replay, the organization and billing. The pages under "Simulation" show invented activity to explain the idea, and say so.
Success looks like a team that installs a decoy in minutes, hears nothing for months, and believes the alert when it comes.

## Brand Personality

Calm, precise, unshowy.
Aetheris should feel like instrumentation built by people who have been paged at 3am, not like a movie hacker console.
Confidence comes from legibility, density done right, and state that is always obvious.
The one expressive note is amber: the color of a lure, used only where the system acts or the user must decide.

## Anti-references

- Neon cyan and magenta glows, gradient text, scanlines, corner brackets, glass panels with inner glow: the cyberpunk console aesthetic.
- Forced preloaders, boot sequences, fake terminals built from divs, decorative pulsing dots.
- Uppercase tracked mono labels above every heading and every metric.
- Five accent colors competing on one screen.
- Version stamps, locale strips, and marketing copy like "God Speed", "lethal", "elevate".

## Design Principles

- State over decoration: every color, motion, and badge encodes a real state or action, otherwise it does not exist.
- Earned familiarity: controls look and behave like the best tools operators already use (Linear, Vercel, Datadog), so the tool disappears into the task.
- Density with hierarchy: many numbers on screen are fine, as long as the eye knows where to land first.
- One accent, locked: amber means "the system is acting or you should act". Red, green, and yellow are semantic threat states only.
- Show the product: the marketing site previews the real dashboard components, never a mockup of them.
- Let people try it: a first-time visitor learns what a decoy is by breaking into one, not by reading about it.

## Accessibility & Inclusion

WCAG 2.2 AA minimum for all text and controls.
Body and muted text at 4.5:1 or better against every surface.
Every animation has a `prefers-reduced-motion` alternative.
Threat states are never conveyed by color alone: each carries a label or icon.
Full keyboard operability for the dashboard, including the command palette and sidebar.
