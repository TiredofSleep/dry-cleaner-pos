'use strict';
module.exports = {
  ABILITIES: [['admin', 'Open the Admin area'], ['drawer', 'Cash drawer in/out'], ['void', 'Void orders'], ['unrack', 'Un-rack ready orders (send back to production)'], ['adjust', 'Discounts & manual adjustments'], ['reports', 'View reports'], ['customers', 'Edit customers'], ['payroll', 'Edit PAYROLL (time entries & pay rates) — official record, logged'], ['employees', 'Manage employees'], ['prices', 'Edit prices & upcharges'], ['settings', 'Change settings & tax'], ['reset', 'Reset data']],
  ROLE_PERMS: { owner: ['admin', 'drawer', 'void', 'unrack', 'adjust', 'reports', 'customers', 'employees', 'payroll', 'prices', 'settings', 'reset'], manager: ['admin', 'drawer', 'void', 'unrack', 'adjust', 'reports', 'customers'], staff: ['unrack'] }
};
