import frappe
from frappe.gettext.translate import compile_translations, get_translations_from_mo
from frappe.tests import IntegrationTestCase
from frappe.translate import get_all_languages

from frappe_books.languages import BANGLA, ensure_languages


class TestLanguages(IntegrationTestCase):
	def test_bangla_is_a_language_users_can_pick(self):
		ensure_languages()
		self.assertIn("bn-BD", get_all_languages())
		self.assertEqual(frappe.db.get_value("Language", "bn-BD", "language_name"), BANGLA["language_name"])

	def test_a_disabled_bangla_is_turned_back_on(self):
		ensure_languages()
		frappe.db.set_value("Language", "bn-BD", "enabled", 0)
		ensure_languages()
		self.assertEqual(frappe.db.get_value("Language", "bn-BD", "enabled"), 1)

	def test_bangla_uses_bangladesh_accounting_terms(self):
		compile_translations("frappe_books", locale="bn_BD", verbose=False)
		translations = get_translations_from_mo("bn-BD", "frappe_books")
		self.assertEqual(translations["Sales Invoice"], "বিক্রয় চালান")
		self.assertEqual(translations["General Ledger"], "সাধারণ খতিয়ান")
		self.assertEqual(translations["Trial Balance"], "রেওয়ামিল")
