-- shipsite_contact_messages in the shape backend-contract.md commits for the
-- owner's Studio inbox: id "msg_" + 16 lowercase hex, path = the page the
-- message was sent from, payload = a JSON object with the form's fields,
-- created_at = an ISO time. The launch migration created a different shape
-- (one column per field, UTC default); no row ever landed in it, so it is
-- replaced outright.
DROP TABLE IF EXISTS shipsite_contact_messages;
CREATE TABLE shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);
