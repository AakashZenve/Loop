package com.loopiaz.model;

import jakarta.persistence.*;

@Entity
@Table(name = "departments")
public class Department {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String name;

    private String code;
    private String category;
    private int orderIndex;
    private boolean active;
    private int crewCount;

    public Department() {}

    public Department(String name, String code, String category, int orderIndex, boolean active) {
        this.name = name;
        this.code = code;
        this.category = category;
        this.orderIndex = orderIndex;
        this.active = active;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public int getOrderIndex() { return orderIndex; }
    public void setOrderIndex(int orderIndex) { this.orderIndex = orderIndex; }

    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }

    public int getCrewCount() { return crewCount; }
    public void setCrewCount(int crewCount) { this.crewCount = crewCount; }
}
