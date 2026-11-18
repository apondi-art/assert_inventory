import db from '../config/db.config.js';

export const AssetReportService = {
  async getAssetReportData(departmentIds?: string[]) {
    let query = db('assets')
      .select(
        'assets.asset_number',
        'assets.name',
        'assets.category',
        'departments.name as department_name',
        'assets.condition',
        'assets.status',
        'assets.verification_status',
        'cb.full_name as created_by_name',
        'assets.created_at'
      )
      .leftJoin('departments', 'assets.dept_id', 'departments.id')
      .leftJoin('users as cb', 'assets.created_by', 'cb.id')
      .whereNull('assets.deleted_at')
      .orderBy('assets.asset_number');

    if (departmentIds && departmentIds.length > 0) {
      query = query.whereIn('assets.dept_id', departmentIds);
    }

    return query;
  }
};
