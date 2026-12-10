package com.loopiaz.controller;

import com.loopiaz.model.Department;
import com.loopiaz.repository.DepartmentRepository;
import com.loopiaz.service.CatalogCacheService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/departments")
@SuppressWarnings("null")
public class DepartmentController {

    private final DepartmentRepository departmentRepository;
    private final CatalogCacheService catalogCacheService;

    public DepartmentController(DepartmentRepository departmentRepository, CatalogCacheService catalogCacheService) {
        this.departmentRepository = departmentRepository;
        this.catalogCacheService = catalogCacheService;
    }

    @GetMapping
    public ResponseEntity<List<Department>> getAllDepartments() {
        return ResponseEntity.ok(catalogCacheService.getAllDepartments());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Department> getDepartmentById(@PathVariable Long id) {
        return departmentRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }
}
