"""
Tests for artifacts/leads-finder/app.py

Run with:  pytest artifacts/leads-finder/tests/
"""
import sys
import json
import unittest.mock as mock
from datetime import date, timedelta

# ── Mock Streamlit before importing app ────────────────────────────────────
# app.py calls st.set_page_config() at module level, so we must patch
# the entire streamlit module before the import happens.
mock_st = mock.MagicMock()
sys.modules["streamlit"] = mock_st

import importlib
import app as _app_module

# Re-export the functions we want to test for convenience
check_config = _app_module.check_config
search_urls = _app_module.search_urls
extract_lead = _app_module.extract_lead


# ── check_config ──────────────────────────────────────────────────────────
class TestCheckConfig:
    def test_returns_empty_list_when_all_vars_set(self, monkeypatch):
        monkeypatch.setattr(_app_module, "TAVILY_KEY", "t-key")
        monkeypatch.setattr(_app_module, "FIRECRAWL_KEY", "f-key")
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "o-key")
        assert check_config() == []

    def test_reports_all_missing_when_all_empty(self, monkeypatch):
        monkeypatch.setattr(_app_module, "TAVILY_KEY", "")
        monkeypatch.setattr(_app_module, "FIRECRAWL_KEY", "")
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "")
        missing = check_config()
        assert "TAVILY_API_KEY" in missing
        assert "FIRECRAWL_API_KEY" in missing
        assert "AI_INTEGRATIONS_OPENAI_API_KEY" in missing

    def test_reports_only_missing_vars(self, monkeypatch):
        monkeypatch.setattr(_app_module, "TAVILY_KEY", "t-key")
        monkeypatch.setattr(_app_module, "FIRECRAWL_KEY", "")
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "o-key")
        missing = check_config()
        assert "FIRECRAWL_API_KEY" in missing
        assert "TAVILY_API_KEY" not in missing
        assert "AI_INTEGRATIONS_OPENAI_API_KEY" not in missing


# ── extract_lead ─────────────────────────────────────────────────────────
class TestExtractLead:
    VALID_LEAD = {
        "שם_לקוח": "דנה כהן",
        "תאריך_אירוע": "",
        "מיקום": "תל אביב",
        "תיאור": "מחפשת צלמת לבת מצווה",
        "טלפון": "050-1234567",
        "מייל": "",
        "תאריך_פרסום": "",
    }

    def _mock_openai(self, response_json: dict):
        """Return a mock OpenAI client that returns the given JSON."""
        content = json.dumps(response_json, ensure_ascii=False)
        mock_choice = mock.MagicMock()
        mock_choice.message.content = content
        mock_response = mock.MagicMock()
        mock_response.choices = [mock_choice]
        mock_client = mock.MagicMock()
        mock_client.chat.completions.create.return_value = mock_response
        return mock_client

    def test_returns_lead_data_for_valid_response(self, monkeypatch):
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "key")
        monkeypatch.setattr(_app_module, "OPENAI_BASE_URL", "")
        with mock.patch("app.OpenAI", return_value=self._mock_openai(self.VALID_LEAD)):
            result = extract_lead("some content", "https://prog.co.il/1")
        assert result is not None
        assert result["שם_לקוח"] == "דנה כהן"
        assert result["קישור"] == "https://prog.co.il/1"

    def test_returns_none_when_result_is_null(self, monkeypatch):
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "key")
        monkeypatch.setattr(_app_module, "OPENAI_BASE_URL", "")
        with mock.patch("app.OpenAI", return_value=self._mock_openai({"result": None})):
            result = extract_lead("some content", "https://prog.co.il/1")
        assert result is None

    def test_returns_none_when_client_name_missing(self, monkeypatch):
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "key")
        monkeypatch.setattr(_app_module, "OPENAI_BASE_URL", "")
        lead_no_name = {**self.VALID_LEAD, "שם_לקוח": ""}
        with mock.patch("app.OpenAI", return_value=self._mock_openai(lead_no_name)):
            result = extract_lead("some content", "https://prog.co.il/1")
        assert result is None

    def test_returns_none_for_past_event_date_ddmmyyyy(self, monkeypatch):
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "key")
        monkeypatch.setattr(_app_module, "OPENAI_BASE_URL", "")
        past_date = (date.today() - timedelta(days=10)).strftime("%d/%m/%Y")
        lead = {**self.VALID_LEAD, "תאריך_אירוע": past_date}
        with mock.patch("app.OpenAI", return_value=self._mock_openai(lead)):
            result = extract_lead("some content", "https://prog.co.il/1")
        assert result is None

    def test_returns_none_for_past_event_date_ddmmyyyy_dot(self, monkeypatch):
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "key")
        monkeypatch.setattr(_app_module, "OPENAI_BASE_URL", "")
        past_date = (date.today() - timedelta(days=5)).strftime("%d.%m.%Y")
        lead = {**self.VALID_LEAD, "תאריך_אירוע": past_date}
        with mock.patch("app.OpenAI", return_value=self._mock_openai(lead)):
            result = extract_lead("some content", "https://prog.co.il/1")
        assert result is None

    def test_returns_none_for_past_event_date_iso(self, monkeypatch):
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "key")
        monkeypatch.setattr(_app_module, "OPENAI_BASE_URL", "")
        past_date = (date.today() - timedelta(days=1)).strftime("%Y-%m-%d")
        lead = {**self.VALID_LEAD, "תאריך_אירוע": past_date}
        with mock.patch("app.OpenAI", return_value=self._mock_openai(lead)):
            result = extract_lead("some content", "https://prog.co.il/1")
        assert result is None

    def test_accepts_future_event_date(self, monkeypatch):
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "key")
        monkeypatch.setattr(_app_module, "OPENAI_BASE_URL", "")
        future_date = (date.today() + timedelta(days=30)).strftime("%d/%m/%Y")
        lead = {**self.VALID_LEAD, "תאריך_אירוע": future_date}
        with mock.patch("app.OpenAI", return_value=self._mock_openai(lead)):
            result = extract_lead("some content", "https://prog.co.il/1")
        assert result is not None

    def test_returns_none_on_json_decode_error(self, monkeypatch):
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "key")
        monkeypatch.setattr(_app_module, "OPENAI_BASE_URL", "")
        mock_choice = mock.MagicMock()
        mock_choice.message.content = "not valid json!!!"
        mock_response = mock.MagicMock()
        mock_response.choices = [mock_choice]
        mock_client = mock.MagicMock()
        mock_client.chat.completions.create.return_value = mock_response
        with mock.patch("app.OpenAI", return_value=mock_client):
            result = extract_lead("content", "https://prog.co.il/1")
        assert result is None

    def test_returns_none_when_llm_returns_empty_string(self, monkeypatch):
        monkeypatch.setattr(_app_module, "OPENAI_KEY", "key")
        monkeypatch.setattr(_app_module, "OPENAI_BASE_URL", "")
        mock_choice = mock.MagicMock()
        mock_choice.message.content = ""
        mock_response = mock.MagicMock()
        mock_response.choices = [mock_choice]
        mock_client = mock.MagicMock()
        mock_client.chat.completions.create.return_value = mock_response
        with mock.patch("app.OpenAI", return_value=mock_client):
            result = extract_lead("content", "https://prog.co.il/1")
        assert result is None


# ── search_urls ───────────────────────────────────────────────────────────
class TestSearchUrls:
    def _make_tavily_response(self, urls: list[str]):
        return {
            "results": [{"url": u, "title": "title", "content": "content"} for u in urls]
        }

    def test_deduplicates_repeated_urls(self, monkeypatch):
        monkeypatch.setattr(_app_module, "TAVILY_KEY", "key")
        url = "https://prog.co.il/post/1"
        mock_client = mock.MagicMock()
        mock_client.search.return_value = self._make_tavily_response([url, url])
        with mock.patch("app.TavilyClient", return_value=mock_client):
            urls = search_urls(max_results_per_query=5, days=7)
        assert urls.count(url) == 1

    def test_filters_out_non_prog_co_il_urls(self, monkeypatch):
        monkeypatch.setattr(_app_module, "TAVILY_KEY", "key")
        mock_client = mock.MagicMock()
        mock_client.search.return_value = self._make_tavily_response([
            "https://prog.co.il/post/1",
            "https://yad2.co.il/irrelevant",
        ])
        with mock.patch("app.TavilyClient", return_value=mock_client):
            urls = search_urls(max_results_per_query=5, days=7)
        assert all("prog.co.il" in u for u in urls)
        assert "https://yad2.co.il/irrelevant" not in urls

    def test_returns_empty_list_when_no_results(self, monkeypatch):
        monkeypatch.setattr(_app_module, "TAVILY_KEY", "key")
        mock_client = mock.MagicMock()
        mock_client.search.return_value = {"results": []}
        with mock.patch("app.TavilyClient", return_value=mock_client):
            urls = search_urls()
        assert urls == []

    def test_collects_urls_across_multiple_queries(self, monkeypatch):
        monkeypatch.setattr(_app_module, "TAVILY_KEY", "key")
        call_count = 0

        def side_effect(**_kwargs):
            nonlocal call_count
            call_count += 1
            return self._make_tavily_response([f"https://prog.co.il/post/{call_count}"])

        mock_client = mock.MagicMock()
        mock_client.search.side_effect = side_effect
        with mock.patch("app.TavilyClient", return_value=mock_client):
            urls = search_urls()
        # SEARCH_QUERIES has 5 entries → 5 calls → 5 unique URLs
        assert len(urls) == len(_app_module.SEARCH_QUERIES)
