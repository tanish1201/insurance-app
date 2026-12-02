"""Self-check for the provider-compatibility switches in docs.py (Groq vs Azure AI Foundry).
Run inside the container: docker compose exec ai-service python eval/test_docs_compat.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import docs  # noqa: E402

opts = docs._request_options(900, "low")
assert opts == {"max_tokens": 900, "response_format": {"type": "json_object"},
                "extra_body": {"reasoning_effort": "low"}}, opts

assert docs._drop_unsupported("Unrecognized request argument supplied: reasoning_effort")
assert docs._drop_unsupported("Unsupported parameter: 'max_tokens'. Use 'max_completion_tokens' instead.")
assert docs._drop_unsupported("response_format json_object is not supported for this model")
assert not docs._drop_unsupported("Unsupported parameter: 'max_tokens'")   # already switched: give up
assert not docs._drop_unsupported("content_filter triggered")              # unrelated 400: fall back

assert docs._request_options(900, "low") == {"max_completion_tokens": 900}
print("ok")
