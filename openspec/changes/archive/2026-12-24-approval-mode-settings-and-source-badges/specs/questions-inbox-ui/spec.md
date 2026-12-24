# Spec Delta: `questions-inbox-ui` (`NPF-36.2`)

## ADDED Requirements

### Requirement: Question Answer Source Audit Badge and HUMAN_WEB Submission
`questionsService.answerQuestion` SHALL default `answer_source` to `"HUMAN_WEB"`. `QuestionInteractiveCard` SHALL render `data-container="question-answer-source-badge"` for `ANSWERED`/`APPLIED` questions (and `DISMISSED` if non-null) even when `answered_by` is `null`, hiding it when `OPEN` or `answer_source` is `null` (`[D2]`, `[A4]`).

#### Scenario: Answering a question from web sends HUMAN_WEB answer_source
- **GIVEN** an authenticated `ARCHITECT` submits an answer in `QuestionInboxList` or `QuestionsInboxView`
- **WHEN** `questionsService.answerQuestion` executes without an explicit override
- **THEN** `PATCH /api/v1/questions/{id}/answer` sends JSON body including `selected_options`, `answer_text`, and `answer_source: "HUMAN_WEB"`

#### Scenario: Render answer_source badge for HUMAN_WEB, AUTO_RECOMMENDED, and SERVICE_TOKEN
- **GIVEN** answered or applied questions with `answer_source` equal to `"HUMAN_WEB"`, `"AUTO_RECOMMENDED"`, and `"SERVICE_TOKEN"` (including `answered_by: null`)
- **WHEN** `QuestionInteractiveCard` renders each card
- **THEN** each displays `question-answer-source-badge` with distinct Spanish labels and styling containing the exact enum code (`HUMAN_WEB`, `AUTO_RECOMMENDED`, or `SERVICE_TOKEN`) even when `answered_by` is absent

#### Scenario: Omit answer_source badge for OPEN or pre-022 null records
- **GIVEN** an `OPEN` question with `answer_source: null` and a pre-`022` `APPLIED` question with `answer_source: null`
- **WHEN** `QuestionInteractiveCard` renders both cards
- **THEN** neither card renders `question-answer-source-badge`
