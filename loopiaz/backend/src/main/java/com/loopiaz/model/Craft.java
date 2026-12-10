package com.loopiaz.model;

import jakarta.persistence.*;

@Entity
@Table(name = "crafts")
public class Craft {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String number; // e.g. "18", "19", "20"

    @Column(nullable = false)
    private String title;

    private String tagline;
    
    @Column(length = 1000)
    private String description;

    private String imageUrl;
    private String category;
    private int orderIndex;

    public Craft() {}

    public Craft(String number, String title, String tagline, String description, String imageUrl, String category, int orderIndex) {
        this.number = number;
        this.title = title;
        this.tagline = tagline;
        this.description = description;
        this.imageUrl = imageUrl;
        this.category = category;
        this.orderIndex = orderIndex;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getNumber() { return number; }
    public void setNumber(String number) { this.number = number; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getTagline() { return tagline; }
    public void setTagline(String tagline) { this.tagline = tagline; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public int getOrderIndex() { return orderIndex; }
    public void setOrderIndex(int orderIndex) { this.orderIndex = orderIndex; }
}
