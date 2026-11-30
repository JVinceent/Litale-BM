# Litale — Backend Implementation Plan

> **Status:** Approved by the project owner. Implement in phases. Do not execute benchmarks or move to the next phase without explicit approval.

## 1. Instructions for Claude Code

You are implementing Litale's backend improvements in the existing repository. Build the simplest working implementation that satisfies the current phase.

- Inspect the relevant existing code, dependencies, configuration, and conventions before editing. Reuse the current architecture, database, storage, and API patterns. Do not rewrite working features.
- Work on **one phase at a time**. Start with Phase 1 unless the project owner explicitly specifies another phase. Do not implement later phases in advance.
- **Build first; testing is gated by the project owner.** Do not automatically run test suites, benchmarks, live model calls, bulk generations, or extensive checks. Provide the minimal command or steps for the owner to run or approve after reviewing the implementation. If a check is explicitly requested, keep it within the approved phase.
- After each phase, stop. Report what changed, the files touched, how to try it, and any genuine blockers. Wait for the owner's feedback before testing or continuing.
- Avoid overengineering: no unnecessary abstractions, agents, frameworks, microservices, dependencies, or model changes. Do not build speculative features.
- Avoid AI slop: prioritize clean code, clear naming, predictable behavior, faithful illustrations, and simple user interactions. Do not invent APIs, results, requirements, or repository details.
- Keep token consumption low: inspect only relevant files, make targeted edits, skip lengthy explanations and repeated summaries. Do not run expensive calls or generate assets unnecessarily.
- Never hardcode API credentials, expose private family assets, or log raw family recordings/transcripts unnecessarily. Reuse existing authentication and storage safeguards.
- If an important prerequisite is missing, identify it rather than guessing. Do not claim a phase has passed when it has only been implemented.

## 2. Project context

Litale is a voice-first web application that turns a grandparent's spoken Tagalog or Taglish family story into a four-scene children's coloring book. It aims to make early reading more personal and relatable for children aged 6–9. The family reviews the story before final illustrations are generated; children can color and read the resulting book.

Existing core backend features:

| Feature | Model | Status |
|---|---|---|
| Speech-to-text (STT) | Whisper Large v3 | Benchmarked and selected by the owner |
| Story processing and scene division | `gpt-oss-120b` | Benchmarked and selected by the owner |
| Scene outlining | Cloudflare FLUX.2 Klein 4B | Selected for current development; image consistency still needs validation |

Keep these models. Do not rebenchmark or replace Whisper or GPT-OSS as part of this work. Text-to-speech/voice cloning, if present elsewhere in Litale, is outside this implementation scope.

### Current issue

The current pipeline passes four independent text prompts to FLUX. The prompts repeat broad appearance descriptions, but there is no shared visual identity. The supplied sample (`prompts.json`, `scene1.jpg`–`scene4.jpg`) shows:

- Character faces, proportions, ages, and art styles drift across pages.
- Scene 2 contains an unintended or merged character-like figure and an unclear necklace exchange.
- Scenes 3 and 4 contain unwanted purple/green coloring.
- Scene 1 has dense hair, foliage, and flowers that are difficult to color.
- The anniversary scene has inconsistent apparent aging. An anniversary does not inherently mean the characters are elderly.

Text prompting alone is not sufficient to guarantee consistent identity or coloring usability.

## 3. Approved solution

Implement **Family Characters**: reusable, family-approved character designs that can appear consistently across pages and stories.

Use **Approach B — AI-generated character reference images**, not a modular SVG avatar engine or LoRA/fine-tuning. Generate a character once, approve it, save the reference, and reuse it for scenes that contain that character. Provide a fixed Litale art-style reference in addition to character references.

Reference conditioning improves the model's opportunity to preserve identity; it does not guarantee exact consistency. Validate this before building the full customization experience.

### Family Characters behavior

- Extract or suggest the relevant people from the story automatically. Character customization is optional; do not force grandparents through a complex setup before recording.
- Allow the family to approve a suggested character or reuse an existing family character. Do not silently merge two different people based only on a name or relationship.
- Allow basic customization: name, apparent age/life stage, face shape, hairstyle, clothing, accessories, and distinguishing features. Unknown details remain unspecified or are presented as editable suggestions, not asserted facts.
- Save approved references so the same family can reuse them across stories. Integrate this concept with the existing Family Story Tree where appropriate; avoid unrelated UI redesigns.
- Only include characters who are relevant to the current scene. A persistent character does not have to appear on every page.
- Keep Pagong/the existing Litale mascot separate from story characters unless the approved story explicitly includes it.
- Use illustrations as the MVP reference assets; real family photo uploads and biometric identity matching are not required.

### Character aging

A persistent identity can have multiple approved life-stage variants (e.g., child, teenager, adult, elderly) when required by the story. Each variant belongs to the same character ID and has its own reference image. Generate new age variants using an approved existing reference as input, maintaining recognizable features as far as the model permits. Do not age characters arbitrarily or generate all variants in advance. Allow scene-specific clothing/actions without changing the underlying identity.

## 4. Approved target architecture

```mermaid
flowchart TD
    A[Voice recording] --> B[Whisper Large v3: transcription]
    B --> C[GPT-OSS-120B: story processing]
    C --> D[Structured scenes and character extraction]
    D --> E[Resolve existing or draft new character references]
    E --> F[Family review: story and character approval]
    F --> G[Backend prompt builder: scene + character refs + fixed style]
    G --> H[FLUX.2 Klein 4B: multi-reference scene outlining]
    H --> I[Image post-processing and quality review]
    I --> J[Four-scene coloring book]
    I -->|Rejected scene| G
```

Character reference assets are stored separately from generated pages. The character registry provides persistent identities and approved reference variants to the prompt builder. A rejected scene can be regenerated independently without changing accepted pages or approved references.

For the MVP, keep this inside the existing backend. The diagram describes logical responsibilities, not a requirement for separate services. Draft reference generation may occur during review; final scene generation requires approval of the relevant story and characters.

## 5. Structured GPT-OSS output

Replace the current prompt-only output (or extend the existing contract compatibly) with a shared character list and four structured scenes. GPT-OSS interprets the story; application code resolves identities, manages references, and constructs final image prompts.

Example payload fragment based on the supplied sampagita story (illustrative schema, not actual transcript output):

```json
{
  "characters": [
    {
      "id": "char_001",
      "role": "female_protagonist",
      "name": null,
      "appearance": {
        "hair": "long hair",
        "clothing": "simple dress"
      }
    },
    {
      "id": "char_002",
      "role": "male_protagonist",
      "name": null,
      "appearance": {
        "hair": "short hair",
        "clothing": "plain shirt"
      }
    }
  ],
  "scenes": [
    {
      "position": 3,
      "characters": [
        {
          "character_id": "char_001",
          "life_stage": null,
          "action": "watches from inside an open window"
        },
        {
          "character_id": "char_002",
          "life_stage": null,
          "action": "plays a guitar outside"
        }
      ],
      "setting": "a house",
      "time": "night",
      "objects": ["guitar", "window"],
      "character_count": 2
    }
  ]
}
```

Production output must contain four ordered scenes; retain existing story text, narration fields, and other required frontend data. Validate scene count, positions, character IDs, and references using the repository's existing schema tools. Treat LLM IDs as story-local until mapped to persistent database IDs; do not trust LLM-generated storage paths or ownership information.

## 6. Reference storage and scene generation

### Minimal registry (Phase 4)

Adapt these logical fields to existing schemas rather than introducing a second database:

| Entity | Minimum information |
|---|---|
| Family character | Persistent ID, owning family/account, name or role, appearance attributes |
| Character reference | Character ID, optional life stage, stored image key/path, approval state |
| Scene character | Scene ID, persistent character ID, selected reference, action and optional outfit |
| Illustration | Scene ID, image key/path, generation/review state; model and seed where supported |

A fixed approved Litale style asset is shared across scenes. Keep approved assets stable; editing a character should not unexpectedly alter existing books. Use existing storage and ownership checks. Avoid new infrastructure unless the repository genuinely lacks a required capability.

### FLUX multi-reference generation

Model: `@cf/black-forest-labs/flux-2-klein-4b`.

The planned integration uses Cloudflare's multi-reference inputs `input_image_0` through `input_image_3` (up to four total). Verify the actual deployed endpoint schema, supported image dimensions, request/response encoding, seed support, and current usage limits before implementation; follow the existing provider client when possible. Do not assume the API or free allowance is unlimited or unchanged. Official model documentation: https://developers.cloudflare.com/workers-ai/models/flux-2-klein-4b/

Example reference mapping for the harana scene:

| Input | Content |
|---|---|
| `input_image_0` | Approved female character reference |
| `input_image_1` | Approved male character reference |
| `input_image_2` | Fixed Litale illustration style reference |
| `input_image_3` | Unused |

The mapping is dynamic: only attach the characters appearing in the scene, then the style reference. Explicitly identify each image's purpose in the prompt; use the provider's documented reference naming convention. Never silently drop a character if the reference limit is exceeded. For the MVP, surface unsupported scenes for review rather than introducing a complicated multi-stage renderer. Normalize reference files to the provider's accepted format and size. Do not use the previous generated scene as the sole source of identity, because drift may accumulate.

Example scene prompt template (adapt reference labels to the verified API):

```text
Create a Litale children's coloring book illustration.
Use the woman from reference image 0 and the man from reference image 1.
Preserve their recognizable facial features, hairstyles and proportions.
Use reference image 2 only for the illustration style, not its subject or layout.

The man sits outside a house playing a guitar. The woman watches from inside
an open window. A crescent moon indicates nighttime. Exactly two people,
with clearly separated bodies and recognizable actions.

Rounded 2D children's storybook line art. Smooth bold black outlines,
large closed white coloring areas, simple relevant background, one clear
narrative action. Pure white interiors and background; no color, gray fill,
shading, gradients, text or watermarks. Keep hair interiors unfilled.
```

Build scene prompts from a small deterministic template, the structured scene data, the approved character mapping, and the fixed art direction. Do not ask the LLM to invent a new style for every scene. Use meaningful outlines instead of color adjectives that encourage unwanted fill. Preserve story facts; only simplify the visual composition.

## 7. Litale illustration standard (approved)

| Property | Target |
|---|---|
| Art direction | Friendly, rounded 2D children's storybook illustration |
| Audience | Children aged 6–9 |
| Lines | Clean, smooth, bold, relatively uniform black contours |
| Characters | Recognizable faces, consistent simplified proportions, clear silhouettes |
| Coloring areas | Generous, enclosed white regions; minimal tiny details |
| Composition | One main narrative action per page; readable character interactions |
| Background | Simple but relevant to the original setting |
| Color | Black line art on white; no unwanted colored or gray fills |
| Shading | No gradients, shadows, or unnecessary hatching |
| Text | No generated text, watermarks, captions, or lettering in the image |
| Fidelity | Preserve approved story events, character identities and cultural details |

Avoid dense realistic/anime-style rendering, accidental extra limbs or characters, fused bodies, busy backgrounds, and decorative visual clutter. Establish one curated reference image that embodies this standard. The style asset is a prerequisite for the full-reference benchmark, not a request to generate a large asset library.

## 8. Image post-processing and QA (approved)

Use lightweight conventional processing (Pillow and/or OpenCV, preferably existing dependencies). Keep the raw generation available according to existing storage/retention rules so that processing can be adjusted without another paid or quota-consuming model call.

- Normalize image format/dimensions and remove unwanted color using grayscale conversion; use calibrated thresholding if needed to achieve black-on-white line art without destroying thin contours or retaining unwanted fills.
- Use connected-component filtering or morphological closing only if needed and supported by reviewed sample results. Do not indiscriminately erase details, join separate shapes, or flood-fill hair and objects.
- Check for decodable image output, expected dimensions, unwanted color/fills, and obvious technical defects. Assess closed contours if the frontend uses bucket-fill coloring; freehand coloring is less sensitive to small gaps.
- Human review remains necessary for character likeness, correct character count, scene accuracy, and age appropriateness. Do not introduce a new vision model for the MVP without approval.
- Allow regeneration of an individual rejected page using the same approved inputs. Do not automatically retry indefinitely or overwrite accepted pages. A bounded/manual retry is preferable while benchmarking.

Post-processing cannot correct malformed anatomy, missing characters, or story errors. Those require regeneration or manual correction.

## 9. Controlled benchmark plan (approved; execute only after owner review)

Keep FLUX.2 Klein 4B, source stories, output dimensions, and seed sets (where supported) consistent. Compare input strategies rather than changing multiple models. Use the existing sampagita story first; expand to other stories only with owner approval.

| Experiment | Input strategy |
|---|---|
| A — Baseline | Existing independent text-only prompts |
| B — Improved text | Structured scene prompts with fixed character descriptions and illustration instructions |
| C — Character references | B + approved character reference images |
| D — Full references | C + fixed Litale style reference |

Reuse the existing baseline images as a qualitative reference; if their original model/settings differ or are unknown, label them historical rather than treating them as a controlled baseline. A matched A run may be required after approval. Do not execute all variants, seeds, or stories automatically. The owner decides which run to perform next and provides personal comments before proceeding. Avoid applying different post-processing across A–D if evaluating the effect of conditioning; evaluate post-processing separately in Phase 6.

### Proposed scoring rubric

Rate each criterion 0–5 (0 = unacceptable, 5 = excellent). For technical defects, 5 means no noticeable defects. Evaluate the complete four-page story for cross-page consistency.

| Criterion | Weight |
|---|---:|
| Character consistency | 30% |
| Scene accuracy | 25% |
| Coloring usability | 25% |
| Art style consistency | 15% |
| Technical defects | 5% |

Weighted score out of 100 = sum of (criterion score / 5 × criterion weight).

Also record model/parameters, seed where available, reference mapping, generation latency, retries, reported Neuron usage (if available), pages accepted without manual correction, and owner comments. Record missing usage data as unavailable, not zero. Do not fabricate scores, costs, or pass thresholds. The project owner decides whether improvement is sufficient to proceed.

## 10. Approved technology stack

| Responsibility | Technology |
|---|---|
| Speech-to-text | Whisper Large v3 (unchanged) |
| Scene division / character extraction | GPT-OSS-120B |
| Character registry | Existing database |
| Character and style reference storage | Existing object/file storage |
| Prompt construction | Backend templates |
| Character reference generation / scene outlining | Cloudflare FLUX.2 Klein 4B |
| Post-processing | Pillow / OpenCV |
| QA | Lightweight rule-based checks + family/owner review |

No new AI model, LoRA training, vector avatar engine, or agent architecture is required. Use the existing language/framework and deployment setup; do not assume Python if the project uses another stack. Respect provider quotas and avoid unnecessary API calls.

## 11. Implementation phases — follow this order

### Phase 1 — Prepare reference-based generation

- [ ] Inspect the existing FLUX integration, sample prompts, and configuration.
- [ ] Implement or extend a small callable generation function/script to accept optional reference images and build the multipart/provider-specific request correctly. Preserve existing text-only behavior.
- [ ] Prepare the input layout for two approved character references and one curated style reference. Provide a simple way to supply these assets and an individual scene prompt. Do not generate or download assets automatically.
- [ ] Make it possible to generate and save one selected scene at a time, using a supplied reference set and seed if supported. Preserve outputs separately from the historical baseline.

**Review gate:** Stop once the code and invocation instructions are ready. The owner reviews the implementation and reference assets, then explicitly authorizes a manual/live generation. No API calls or full-book runs before that approval. Do not start Phase 2 yet.

### Phase 2 — Benchmark reference-based generation

- [ ] Prepare a minimal runner or repeatable manual procedure for experiments A–D and a results log with the rubric in Section 9.
- [ ] Allow selecting one experiment and one scene/story at a time; reuse the Phase 1 integration.
- [ ] After approval, execute only the requested generation(s). Collect outputs and owner feedback before running more.

**Review gate:** Owner reviews actual images and benchmark results and decides whether FLUX reference conditioning is good enough. Do not claim success or proceed to Phase 3 without that decision.

### Phase 3 — Restructure GPT-OSS output

- [ ] Add character extraction and structured four-scene data using the existing GPT-OSS integration.
- [ ] Add minimal schema validation and deterministic scene-prompt construction. Preserve approved narrative and frontend compatibility.
- [ ] Keep character IDs and per-scene actions linked; support optional life-stage metadata. Use temporary mappings until the persistent registry is built.

**Review gate:** Owner reviews the structured output contract and approves any model calls or sample transcript tests separately.

### Phase 4 — Implement persistent character registry and aging

- [ ] Add the minimal persistent character/reference data model and storage integration.
- [ ] Resolve story-local IDs to approved family characters; reuse stored references across scenes and stories.
- [ ] Support on-demand life-stage variants tied to the same character identity and approval state.
- [ ] Enforce ownership and preserve prior approved assets.

**Review gate:** Owner reviews schema, migrations and asset behavior before approving any migration execution or integration testing.

### Phase 5 — Implement Family Characters customization and approval

- [ ] Add minimal backend operations for suggesting, creating, editing, approving, and reusing character references, following existing API conventions.
- [ ] Integrate character approval into the existing story review workflow; do not generate final scenes before required approval.
- [ ] Coordinate with the frontend rather than rebuilding it. Keep customization optional and simple.
- [ ] Assemble scene-specific reference mappings from approved records and the fixed style asset.

**Review gate:** Owner reviews the customization/approval workflow before end-to-end testing.

### Phase 6 — Image post-processing and QA

- [ ] Add the minimal processing pipeline and basic technical checks from Section 8.
- [ ] Preserve raw outputs and support individual scene rejection/regeneration without affecting approved pages.
- [ ] Calibrate processing only against owner-approved sample images; introduce additional filters only if needed.
- [ ] Prepare a concise final integration-test procedure for the full four-scene workflow, including consistency and coloring usability.

**Review gate:** Owner approves targeted tests, then the full workflow test if desired. Do not treat an implemented pipeline as a validated product.

## 12. Out of scope

- Replacing or rebenchmarking the selected STT and scene-division models.
- Full custom SVG avatar system, 3D characters, fine-tuning/LoRA, autonomous QA agents, or adding paid vision models.
- Redesigning unrelated frontend screens, adding new services, or changing hosting/database providers without approval.
- Real-person photo upload, voice cloning changes, or unrestricted automatic generation/retries.

## 13. Immediate task for Claude Code

**Implement Phase 1 only.** Inspect the repository, make the smallest reference-generation change, and stop for the project owner's review. Do not run tests or live model requests yet. Do not implement the other phases in this session unless the owner explicitly advances the work.

End each phase with a short handoff:

```text
Phase: [number / name]
Implemented: [brief summary]
Files changed: [paths]
How to run after approval: [minimal command or steps]
Not run: [tests / model calls / benchmarks]
Blockers or decisions: [only if applicable]
Status: Awaiting owner review
```

## 14. Source context and assumptions

This plan records the owner's approval of Family Characters, Approach B, the revised backend architecture, character aging, multi-reference generation, the rounded illustration standard, post-processing and QA, benchmarking, the proposed technology stack, and the phased development order. It is based on the supplied Litale HCI documentation, pitch deck, prompts, four sample images, and prior design discussion. The example data contracts and phase gates are implementation guidance, not descriptions of code already present in the repository. The repository and live provider endpoint have not been inspected or tested as part of writing this plan; verify only the necessary details in the relevant implementation phase.
