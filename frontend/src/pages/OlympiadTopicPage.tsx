/*
This file shows one topic of the olympiad preparation (/olympiad/2-1 for § 2.1, /olympiad/2-2 for § 2.2, /olympiad/2-3 for § 2.3): its heading
and its own page block.
Edit this file when a new topic is added: put its block into TOPIC_PAGES below.
Do not copy this file. A new topic gets its own block file in src/olympiad/ (copy TablesTopic.tsx).
*/

import { Link, useParams } from "react-router-dom";
import { findTopic } from "../olympiad/topics";
import { GraphsTopic } from "../olympiad/GraphsTopic";
import { RecordTopic } from "../olympiad/RecordTopic";
import { TablesTopic } from "../olympiad/TablesTopic";
import { t } from "../shared/i18n";

const TOPIC_PAGES: Record<string, () => React.ReactNode> = {
  "2-1": () => <TablesTopic />,
  "2-2": () => <GraphsTopic />,
  "2-3": () => <RecordTopic />,
};

export function OlympiadTopicPage() {
  const { topicId } = useParams();
  const topic = findTopic(topicId);
  const content = topic ? TOPIC_PAGES[topic.id] : undefined;

  return (
    <main className="page olymp-page">
      <Link to="/olympiad" className="olymp-back">
        ← {t("olymp.back")}
      </Link>
      {topic && content ? (
        <>
          <div className="page-head">
            <div>
              <span className="badge accent">{t("olymp.section", { n: topic.section })}</span>
              <h1>{topic.title}</h1>
              <p>{topic.lead}</p>
            </div>
          </div>
          {content()}
        </>
      ) : (
        <section className="empty">
          <h2>{t("olymp.notFound")}</h2>
        </section>
      )}
    </main>
  );
}
